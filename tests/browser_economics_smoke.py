"""Optional local browser smoke using mocked API, not hosted Auth or PostgREST.
Run against a production build on localhost:3088 with Python playwright and Chromium.
"""
from playwright.sync_api import sync_playwright, expect
import os

BASE = os.getenv("ECONOMICS_SMOKE_URL", "http://127.0.0.1:3088")
W = "20000000-0000-0000-0000-000000000001"
URL = f"{BASE}/workspaces/{W}/economics"
INPUT = {"campaignName":"Fictional campaign","aov":200000,"grossMargin":5000,"fulfillment":10000,"desiredProfit":20000,"gatewayFee":200,"rtoCost":6000,"closeRate":1000,"mediaSpend":1000000,"revenue":4000000,"acquiredCustomers":10,"lifetimeProfit":180000}
RESULT = {"gstInclusiveSpend":1180000,"mac":60000,"maxNetMediaCpa":50847,"maxLeadCost":5085,"breakEvenRoas":2,"realCpa":118000,"mer":3.389831,"ltvCac":1.525424,"cpaExceedsMac":True,"offerUnprofitable":False}

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None, args=["--no-sandbox","--disable-dev-shm-usage"])
    page=browser.new_page(viewport={"width":1280,"height":900})
    posted=[]
    def handler(route):
        if route.request.method=="POST":
            payload=route.request.post_data_json
            assert payload==INPUT, payload
            posted.append(payload)
            route.fulfill(status=201,json={"sheet":{"id":"fictional-id","created_at":"2026-12-29T00:00:00Z","input_json":INPUT,"result_json":RESULT}})
        else:
            route.fulfill(status=200,json={"workspaceName":"Fictional Client","canSave":True,"sheets":[]})
    page.route(f"**/api/workspaces/{W}/economics",handler)
    page.goto(URL)
    expect(page.get_by_text("Fictional Client",exact=True)).to_be_visible()
    for label,value in [
        ("Campaign or scenario name","Fictional campaign"),("Average order value (₹)","2000"),
        ("Gross margin (%)","50"),("Fulfillment cost / order (₹)","100"),("Desired profit / customer (₹)","200"),
        ("Payment gateway fee (%)","2"),("Expected RTO cost / order (₹)","60"),("Lead-to-sale close rate (%)","10"),
        ("Monthly media spend, before GST (₹)","10000"),("Monthly revenue (₹)","40000"),
        ("Acquired customers","10"),("Lifetime gross profit / customer (₹), optional","1800")
    ]: page.get_by_label(label,exact=True).fill(value)
    expect(page.get_by_text("CPA exceeds MAC.",exact=False)).to_be_visible()
    expect(page.get_by_text("₹1,180.00",exact=True)).to_be_visible()
    page.get_by_role("button",name="Save calculation").click()
    expect(page.get_by_text("Calculation saved to this workspace.")).to_be_visible()
    expect(page.get_by_role("cell",name="Above MAC")).to_be_visible()
    assert len(posted)==1
    page.get_by_label("Average order value (₹)",exact=True).fill("50")
    page.get_by_role("button",name="Load",exact=True).click()
    expect(page.get_by_label("Average order value (₹)",exact=True)).to_have_value("2000")
    # Small viewport: ensure the form remains usable.
    page.set_viewport_size({"width":390,"height":844})
    expect(page.get_by_role("button",name="Save calculation")).to_be_enabled()
    print("Browser smoke PASS: input conversion, red alert, save, history, reload, narrow viewport (mock API)")
    browser.close()
