"""Test the packaged Wallets screen without an extension, production authentication, or external networking."""
from playwright.sync_api import sync_playwright,expect
from urllib.request import urlopen
from pathlib import Path
import argparse, os, time, subprocess

parser = argparse.ArgumentParser(description="Run an isolated phone-sized Wallets flow after npm run build:dev.")
parser.add_argument("--chromium", required=True, help="Path to an installed Chromium binary")
parser.add_argument("--width", type=int, default=390)
parser.add_argument("--port", type=int, default=48876)
parser.add_argument("--screenshot", type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
width = args.width
base = f"http://127.0.0.1:{args.port}"

origin=base
with open(os.devnull,'w') as log:
 proc=subprocess.Popen(['node','node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',str(args.port),'--strictPort'],cwd=root,stdout=log,stderr=subprocess.STDOUT,env={**os.environ,'SENDA_AGENT_TREASURY_READ_ENABLED':'false','SENDA_ACTIVITY_INDEX_ENABLED':'false'})
 try:
  for i in range(80):
   if proc.poll() is not None: raise RuntimeError('Preview stopped')
   try:
    with urlopen(base+'/wallets',timeout=3) as r:
     if r.status==200: break
   except Exception: time.sleep(.2)
  else: raise RuntimeError('Preview unavailable')
  with sync_playwright() as p:
   b=p.chromium.launch(executable_path=args.chromium,args=['--disable-gpu','--single-process','--no-zygote','--proxy-server=http://127.0.0.1:9'])
   c=b.new_context(viewport={'width':width,'height':920},device_scale_factor=2,is_mobile=True,has_touch=True,service_workers='block',user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')
   page=c.new_page(); unexpected=[]
   page.on('pageerror',lambda e:unexpected.append(str(e)))
   browser_writes=[]
   page.on('request',lambda r:browser_writes.append(r.method) if r.method!='GET' else None)
   assert page.goto(origin+'/wallets',wait_until='commit').status==200
   page.wait_for_function("Boolean(window.__sendaDoorBound)", timeout=20000)
   enter = page.get_by_role('button',name='Enter',exact=True)
   if enter.is_visible(): enter.tap()
   expect(page.get_by_role('heading',name='Wallets',exact=True)).to_be_visible(timeout=14000)
   solana_list=page.get_by_role('list',name='Solana wallet providers')
   expect(solana_list.locator('li')).to_have_count(3,timeout=14000)
   assert solana_list.get_by_role('button').first.bounding_box()['height']>=44
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
   if args.screenshot: page.screenshot(path=args.screenshot)
   expect(page.get_by_role('navigation',name='Wallets navigation').get_by_role('button',name='Connect')).to_have_attribute('aria-current','page')
   page.get_by_role('button',name='Ethereum',exact=True).tap()
   network=page.get_by_role('list',name='Ethereum wallet providers')
   expect(network).to_be_visible()
   expect(network.get_by_role('button',name='MetaMask Not available')).to_be_disabled()
   expect(solana_list).to_have_count(0)
   page.get_by_role('button',name='Solana',exact=True).tap()
   expect(solana_list).to_be_visible()
   page.get_by_role('button',name='All Solana wallets').tap()
   expect(solana_list.locator('li')).to_have_count(10)
   expect(solana_list.get_by_role('button',name='Phantom Not available')).to_be_disabled()
   page.get_by_role('button',name='Show fewer wallets').tap()
   expect(page.get_by_role('list',name='Solana wallet providers').locator('li')).to_have_count(3)
   receive=page.locator('summary').get_by_text('Receive & address book',exact=True)
   receive.tap()
   expect(page.locator('details').filter(has=receive)).to_have_attribute('open','')
   assert page.get_by_role('button',name='Open or create Coffer wallets').count()==0
   prior_writes=len(browser_writes)
   page.locator('summary').get_by_text('Coffer wallets',exact=True).tap()
   expect(page.get_by_role('button',name='Open or create Coffer wallets')).to_be_visible()
   expect(page.get_by_role('heading',name='Trading, transfers, bank, neobank.')).to_have_count(0)
   assert len(browser_writes)==prior_writes
   page.get_by_role('link',name='Activity',exact=True).tap()
   expect(page).to_have_url(origin+'/wallets/activity')
   expect(page.get_by_role('navigation',name='Wallets navigation').get_by_role('button',name='Activity')).to_have_attribute('aria-current','page')
   assert not unexpected,unexpected
   print(f'PASS {width}px: packaged Wallets route, 44px target, unapproved loopback Phantom handoff disabled, network filter, expand/collapse, lazy tools, actual Activity navigation; no external calls or funds')
   b.close()
 finally:
  proc.terminate()
  try:proc.wait(timeout=6)
  except subprocess.TimeoutExpired:proc.kill()
