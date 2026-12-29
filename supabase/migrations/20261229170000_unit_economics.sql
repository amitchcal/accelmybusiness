-- US-1.2: immutable, server-computed economics snapshots. No live ad integrations.
begin;
alter table public.unit_economics add column result_json jsonb;
alter table public.unit_economics add column created_by uuid references auth.users(id);
-- Legacy numeric columns remain projections for existing schema compatibility.
-- Versioned inputs/results are canonical integer paise and basis points.
alter table public.unit_economics add constraint economics_snapshot_integrity check (
 (result_json is null and created_by is null) or (result_json is not null and created_by is not null)
);
create index unit_economics_workspace_history on public.unit_economics(workspace_id,created_at desc,id desc);
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check
 check(operation in ('read','rename','economics_read','economics_save'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save') then
   raise exception 'invalid audit request';
 end if;
 if exists (select 1 from public.workspace_members m
   where m.workspace_id=w and m.user_id=(select auth.uid())
   and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
   or (op='economics_save' and m.role in ('owner','admin','manager')))) then return; end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation)
 values ((select auth.uid()),w,op);
end;
$$;

-- Exact PostgreSQL arithmetic; explicit field whitelist, integer and range validation.
create function private.calculate_economics_v1(x jsonb) returns jsonb
language plpgsql immutable security invoker set search_path = '' as $$
declare
 k text; n numeric; spend numeric; contribution numeric; mac numeric; cpa numeric;
begin
 if jsonb_typeof(x) is distinct from 'object' or
 (select count(*) from jsonb_object_keys(x))<>12 or
 not (x ?& array['campaignName','aov','fulfillment','desiredProfit','mediaSpend','revenue','rtoCost','grossMargin','closeRate','gatewayFee','acquiredCustomers','lifetimeProfit'])
 then raise exception 'invalid sheet fields' using errcode='22023'; end if;
 if jsonb_typeof(x->'campaignName') is distinct from 'string' or char_length(btrim(x->>'campaignName')) not between 1 and 100 then
 raise exception 'invalid campaign name' using errcode='22023'; end if;
 foreach k in array array['aov','fulfillment','desiredProfit','mediaSpend','revenue','rtoCost','grossMargin','closeRate','gatewayFee','acquiredCustomers','lifetimeProfit'] loop
   if k='lifetimeProfit' and x->k='null'::jsonb then continue; end if;
   if jsonb_typeof(x->k) is distinct from 'number' then raise exception 'invalid value' using errcode='22023'; end if;
   n=(x->>k)::numeric;
   if n<>trunc(n) or n<0 or n>(case when k in ('grossMargin','closeRate','gatewayFee') then 10000 when k='acquiredCustomers' then 10000000 else 5000000000 end) then
     raise exception 'invalid numeric range or precision' using errcode='22023';
   end if;
 end loop;
 spend=round((x->>'mediaSpend')::numeric*1.18);
 contribution=(x->>'aov')::numeric*((x->>'grossMargin')::numeric-(x->>'gatewayFee')::numeric)/10000
 -(x->>'fulfillment')::numeric-(x->>'desiredProfit')::numeric-(x->>'rtoCost')::numeric;
 mac=round(greatest(0,contribution));
 cpa=round(spend/nullif((x->>'acquiredCustomers')::numeric,0));
 return jsonb_build_object(
 'gstInclusiveSpend',spend,'mac',mac,'maxNetMediaCpa',round(mac/1.18),
 'maxLeadCost',round(mac*(x->>'closeRate')::numeric/11800),
 'breakEvenRoas',round(10000/nullif((x->>'grossMargin')::numeric,0),6),
 'realCpa',cpa,'mer',round((x->>'revenue')::numeric/nullif(spend,0),6),
 'ltvCac',case when (x->>'acquiredCustomers')::numeric=0 then null else round((x->>'lifetimeProfit')::numeric*(x->>'acquiredCustomers')::numeric/nullif(spend,0),6) end,
 'cpaExceedsMac',cpa>mac,'offerUnprofitable',contribution<0);
end;
$$;
revoke all on function private.calculate_economics_v1(jsonb) from public,anon,authenticated;

-- Invoker reads respect RLS; null denotes absent/unauthorized even when no sheets exist.
create function public.list_workspace_economics(w uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare result jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'canSave',x.role in ('owner','admin','manager'),
 'sheets',coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at desc,s.id desc)
   from (select e.id,e.created_at,e.input_json,e.result_json from public.unit_economics e
      where e.workspace_id=w and e.agency_id=x.agency_id and e.result_json is not null
      order by e.created_at desc,e.id desc limit 100) s),'[]'::jsonb))
 into result from public.list_my_workspaces() x where x.id=w;
 -- An empty assigned workspace is distinct from a denied workspace.
 if result is null then perform private.record_workspace_denial(w,'economics_read'); end if;
 return result;
end;
$$;

-- Privileged write is only through this narrowly scoped RPC. No INSERT/UPDATE grants on the table.
-- Verify and lock membership, derive agency from that row, calculate all results in the database.
create function public.save_workspace_economics(w uuid,x jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a uuid; actor uuid:=(select auth.uid()); r jsonb; saved public.unit_economics;
begin
 if actor is null then raise exception 'authentication required' using errcode='42501'; end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor
 and m.role in ('owner','admin','manager') for share;
 if not found then perform private.record_workspace_denial(w,'economics_save'); return null; end if;
 r=private.calculate_economics_v1(x);
 x=jsonb_set(x,'{campaignName}',to_jsonb(btrim(x->>'campaignName')));
 insert into public.unit_economics(agency_id,workspace_id,created_by,aov,gross_margin_pct,fulfillment_cost,desired_profit,close_rate_pct,monthly_ad_spend,mac,breakeven_roas,mer,input_json,result_json)
 values(a,w,actor,(x->>'aov')::numeric/100,(x->>'grossMargin')::numeric/100,(x->>'fulfillment')::numeric/100,(x->>'desiredProfit')::numeric/100,(x->>'closeRate')::numeric/100,(x->>'mediaSpend')::numeric/100,(r->>'mac')::numeric/100,(r->>'breakEvenRoas')::numeric,(r->>'mer')::numeric,x,r)
 returning * into saved;
 return jsonb_build_object('id',saved.id,'created_at',saved.created_at,'input_json',saved.input_json,'result_json',saved.result_json);
end;
$$;
revoke all on function public.list_workspace_economics(uuid),public.save_workspace_economics(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.list_workspace_economics(uuid),public.save_workspace_economics(uuid,jsonb) to authenticated;
commit;
