"""Exercise Chat/Agent through browser-use and an isolated Chromium CDP session.

Run Vite in FastAPI mode, then:
  python scripts/test_agent_browser.py --base-url http://127.0.0.1:8080

Requires the browser-use CLI and a Chromium executable (cached Playwright
Chromium is detected automatically). No Playwright API, real provider request,
personal browser profile, or production account is used. Screenshots and the
test browser's temporary profile go to a printed temporary directory.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen


INIT = r"""(() => {
  localStorage.setItem('lang', 'en');
  localStorage.setItem('theme', 'light');
  window.__agentRequests = [];
  window.__chatRequests = [];
  window.__chatFixture = 'data: {"choices":[{"delta":{"content":"Chat fixture answer."}}]}\n\ndata: [DONE]\n\n';
  window.__agentFixture = {reply: 'Ready.', trace: [], actions: []};
  window.__agentStatus = 200;
  window.__agentHold = false;
  window.__agentNavigations = [];
  const nativePushState = history.pushState.bind(history);
  history.pushState = (...args) => {
    const path = new URL(String(args[2]), location.href).pathname;
    if (location.pathname === '/dashboard/chat' && path !== '/dashboard/chat') {
      window.__agentNavigations.push({path, chats: localStorage.getItem('kb_chat_sessions_v1_demo-aman')});
    }
    return nativePushState(...args);
  };
  window.__appErrors = [];
  addEventListener('error', event => window.__appErrors.push(event.message));
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, options = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (url.pathname === '/agent/task') {
      window.__agentRequests.push(JSON.parse(options.body));
      const body = JSON.stringify(window.__agentFixture);
      const status = window.__agentStatus;
      const respond = () => new Response(body, {status, headers: {'Content-Type': 'application/json'}});
      if (window.__agentHold) return await new Promise(resolve => {
        window.__releaseAgent = () => { window.__agentHold = false; resolve(respond()); };
      });
      return respond();
    }
    if (url.pathname === '/chat/stream') {
      window.__chatRequests.push(JSON.parse(options.body));
      return new Response(window.__chatFixture,
        {headers: {'Content-Type': 'text/event-stream'}});
    }
    if (url.hostname === 'api.openweathermap.org') return new Response('{}', {status: 503});
    if (url.pathname.includes('/market')) return new Response(JSON.stringify({
      rows: [], sources: [], updated_at: null,
      meta: {freshness: 'unavailable', message: 'Browser fixture: no quotation available.'}
    }), {headers: {'Content-Type': 'application/json'}});
    return nativeFetch(input, options);
  };
})();"""


CHECKS = r"""
import json
import time
from pathlib import Path

base = __BASE__
artifacts = Path(__ARTIFACTS__)
farm_key = 'krishibondhu_farm_profile_v1:demo-aman'

def wait(expression, label, timeout=25):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            result = js(expression)
            if result:
                return result
        except RuntimeError:
            pass
        time.sleep(0.2)
    capture_screenshot(str(artifacts / 'failure.png'))
    print('Failure farm state:', profile() if 'profile' in globals() else None, flush=True)
    raise AssertionError(label)

def click(role, name, prefix=False):
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        nodes = cdp('Accessibility.getFullAXTree').get('nodes', [])
        for node in nodes:
            title = node.get('name', {}).get('value', '')
            if node.get('role', {}).get('value') != role:
                continue
            if title != name and not (prefix and title.startswith(name)):
                continue
            target = node.get('backendDOMNodeId')
            if not target:
                continue
            cdp('DOM.scrollIntoViewIfNeeded', backendNodeId=target)
            box = cdp('DOM.getBoxModel', backendNodeId=target)['model']['content']
            click_at_xy(sum(box[0::2]) / 4, sum(box[1::2]) / 4)
            return
        time.sleep(0.2)
    capture_screenshot(str(artifacts / 'failure.png'))
    print(page_info(), flush=True)
    print([(n.get('role', {}).get('value'), n.get('name', {}).get('value')) for n in cdp('Accessibility.getFullAXTree').get('nodes', []) if n.get('role', {}).get('value') in ('button', 'heading', 'radio')], flush=True)
    raise AssertionError(f'Could not find {role}: {name}')

def profile():
    return js('JSON.parse(localStorage.getItem(' + json.dumps(farm_key) + '))')

def fixture(actions, reply='Tools checked. Browser changes are ready.'):
    value = {'reply': reply, 'actions': actions, 'response_mode': 'llm', 'trace': [
        {'node': 'read_farm', 'output': 'Read saved farm snapshot.', 'source': 'Your farm profile'},
        {'node': 'weather', 'output': 'Forecast fixture retrieved.', 'source': 'Browser fixture'},
    ]}
    js('window.__agentStatus = 200; window.__agentFixture = ' + json.dumps(value))

def send(message):
    fill_input('form input:not([type="radio"])', message, timeout=20)
    click('button', 'Send message')

def done():
    wait("!!document.querySelector('form input:not([type=radio])') && !document.querySelector('form input:not([type=radio])').disabled", 'Request did not finish')

def check(label):
    print('PASS: ' + label, flush=True)

new_tab('about:blank')
cdp('Emulation.setDeviceMetricsOverride', width=1440, height=1000, deviceScaleFactor=1, mobile=False)
cdp('Network.enable')
cdp('Network.setBlockedURLs', urls=['https://fonts.googleapis.com/*', 'https://fonts.gstatic.com/*',
    'https://identitytoolkit.googleapis.com/*', 'https://securetoken.googleapis.com/*'])
cdp('Page.addScriptToEvaluateOnNewDocument', source=__INIT__)
goto_url(base + '/login?redirect=%2Fdashboard%2Fchat')
wait_for_load()
click('button', 'Aman rice grower', prefix=True)
wait("location.pathname === '/dashboard/chat' && !!document.querySelector('form input')", 'Demo login did not reach advisor', 60)
wait('!!localStorage.getItem(' + json.dumps(farm_key) + ')', 'Farm profile did not initialize')
initial = profile()
assert initial['isDemo'] is True
check('Real demo login opens advisor with an account-scoped farm profile')

wait("!!document.querySelector('input[type=radio]:checked')", 'Chat/Agent mode selector missing')
send('Explain crop rotation.')
wait('window.__chatRequests.length === 1', 'Chat mode did not use streaming chat')
done()
assert js('window.__agentRequests.length') == 0
assert profile() == initial
check('Chat mode streams an answer without invoking actions')

partial = 'Inspect the leaf underside.'
events = ('data: ' + json.dumps({'choices': [{'delta': {'content': partial}}]}) + '\n\n' +
          'data: ' + json.dumps({'error': {'message': 'Synthetic upstream failure'}}) + '\n\n' +
          'data: [DONE]\n\n')
js('window.__chatFixture = ' + json.dumps(events))
send('Explain a crop symptom with an interrupted stream.')
wait('window.__chatRequests.length === 2', 'Interrupted chat request missing')
done()
wait('document.body.innerText.includes("This reply was interrupted")', 'Interrupted answer notice missing')
assert js('document.body.innerText.includes(' + json.dumps(partial) + ')')
assert not js('document.body.innerText.includes("Synthetic upstream failure")')
check('Interrupted chat retains visible partial text and shows a sanitized interruption notice')

js('window.__chatFixture = ' + json.dumps('data: ' + json.dumps({'error': {'message': 'Synthetic upstream failure'}}) + '\n\ndata: [DONE]\n\n'))
send('Try the advisor while it is unavailable.')
wait('window.__chatRequests.length === 3', 'Unavailable chat request missing')
done()
wait('!!document.querySelector("[role=alert]")', 'Unavailable advisor notice missing')
assert not js('document.body.innerText.includes("Synthetic upstream failure")')
check('An unavailable chat shows a useful error without exposing upstream details')

js('window.__chatFixture = ' + json.dumps('data: {"choices":[{"delta":{"content":"Recovered chat answer."}}]}\n\ndata: [DONE]\n\n'))
send('Try again with a recovered connection.')
wait('window.__chatRequests.length === 4', 'Recovered chat request missing')
done()
wait('document.body.innerText.includes("Recovered chat answer.")', 'Recovered answer missing')
history = js('window.__chatRequests[3].messages')
assert [m['content'] for m in history if m['role'] == 'assistant'] == ['Chat fixture answer.']
assert profile() == initial
check('Retry succeeds and prior incomplete answers and service errors do not contaminate model history')

click('radio', 'Agent')
fixture([
    {'type': 'add_crop', 'crop': {'name': 'Cucumber', 'nameBn': '\u09b6\u09b8\u09be', 'plantingDate': '2026-12-10'}},
    {'type': 'update_profile', 'patch': {'upazila': 'Browser test area'}},
])
send('Add cucumber planted on 2026-12-10 and set my upazila to Browser test area. Check the weather.')
wait('window.__agentRequests.length === 1', 'Agent mode did not call task endpoint')
done()
wait('document.body.innerText.includes("Agent activity")', 'Agent activity result missing')
saved = profile()
assert saved['upazila'] == 'Browser test area'
assert any(crop['name'] == 'Cucumber' and crop['plantingDate'] == '2026-12-10' for crop in saved['crops'])
assert saved['isDemo'] == initial['isDemo']
assert js("location.pathname === '/dashboard/chat'")
request = js('window.__agentRequests[0]')
assert request['context']['farm'] == initial
check('Agent sends current farm context and applies changes without unrequested navigation')
capture_screenshot(str(artifacts / 'agent-desktop.png'))
click('button', 'Undo changes')
wait('JSON.stringify(JSON.parse(localStorage.getItem(' + json.dumps(farm_key) + '))) === ' + json.dumps(json.dumps(initial, separators=(',', ':'), ensure_ascii=False)), 'Undo did not restore farm')
assert profile() == initial
check('Undo restores exactly the farm changes made by the agent')

fixture([
    {'type': 'open_page', 'page': 'weather'},
    {'type': 'update_profile', 'patch': {'upazila': 'Must not persist'}},
    {'type': 'open_page', 'page': 'https://example.invalid/'},
])
send('Open an unsupported destination.')
wait('window.__agentRequests.length === 2', 'Invalid fixture request missing')
done()
assert profile() == initial
assert js("location.pathname === '/dashboard/chat'")
check('Unknown destinations reject the entire action list without partial writes')

fixture([{'type': 'update_profile', 'patch': {'upazila': 'Must not persist'}},
         {'type': 'open_page', 'page': 'weather'}])
js('window.__agentStatus = 503')
send('Update my farm with a service failure.')
wait('window.__agentRequests.length === 3', 'Failure fixture request missing')
done()
assert profile() == initial
assert js("location.pathname === '/dashboard/chat'")
check('Service failure leaves the farm profile unchanged')

fixture([{'type': 'update_profile', 'patch': {'upazila': 'Must not persist'}},
         {'type': 'open_page', 'page': 'weather'}])
js('window.__nativeStorageSet = Storage.prototype.setItem; Storage.prototype.setItem = function(key, value) { if (key === ' + json.dumps(farm_key) + ') throw new DOMException("Fixture quota exceeded", "QuotaExceededError"); return window.__nativeStorageSet.call(this, key, value); }')
send('Update my farm while storage is full.')
wait('window.__agentRequests.length === 4', 'Storage failure fixture request missing')
done()
assert profile() == initial
assert js("location.pathname === '/dashboard/chat'")
assert not js("document.querySelector('[aria-label=\"Agent activity\"]')?.innerText.includes('Saved in this browser')")
js('Storage.prototype.setItem = window.__nativeStorageSet')
check('Storage quota failure reports failure without a mutation or success receipt')

fixture([{'type': 'update_crop', 'cropId': 'missing-crop', 'patch': {'stage': 'flowering'}},
         {'type': 'open_page', 'page': 'weather'}])
send('Update a crop that no longer exists and open weather.')
wait('window.__agentRequests.length === 5', 'Failed action request missing')
done()
assert profile() == initial
assert js("location.pathname === '/dashboard/chat'")
check('A failed crop action prevents navigation and partial farm changes')

fixture([{'type': 'open_page', 'page': 'crop-calendar'}], 'Navigation reply must be saved first.')
js('Storage.prototype.setItem = function(key, value) { if (key === "kb_chat_sessions_v1_demo-aman") throw new DOMException("Fixture quota exceeded", "QuotaExceededError"); return window.__nativeStorageSet.call(this, key, value); }')
send('Open the crop calendar while chat storage is full.')
wait('window.__agentRequests.length === 6', 'Chat storage failure request missing')
done()
assert js("location.pathname === '/dashboard/chat'")
assert profile() == initial
js('Storage.prototype.setItem = window.__nativeStorageSet')
check('Chat storage failure keeps the completed reply visible and prevents navigation')

fixture([{'type': 'update_profile', 'patch': {'upazila': 'Must not use stale farm'}},
         {'type': 'open_page', 'page': 'weather'}])
js('window.__agentHold = true; window.__releaseAgent = undefined')
send('Update my upazila and open weather while the farm changes.')
wait('typeof window.__releaseAgent === "function"', 'Held stale-farm request missing')
click('combobox', 'District')
for key, code in [('Home', 36), ('Enter', 13)]:
    cdp('Input.dispatchKeyEvent', type='keyDown', key=key, windowsVirtualKeyCode=code)
    cdp('Input.dispatchKeyEvent', type='keyUp', key=key, windowsVirtualKeyCode=code)
wait('JSON.parse(localStorage.getItem(' + json.dumps(farm_key) + ')).district !== ' + json.dumps(initial['district']), 'District edit did not persist')
initial = profile()
js('window.__releaseAgent()')
done()
assert profile() == initial
assert js("location.pathname === '/dashboard/chat'")
check('A concurrent farm edit prevents stale actions and navigation')

fixture([{'type': 'update_profile', 'patch': {'upazila': 'Must not follow switched chat'}},
         {'type': 'open_page', 'page': 'weather'}], 'Delayed original conversation reply.')
js('window.__agentHold = true; window.__releaseAgent = undefined')
send('Read my farm profile slowly.')
wait('typeof window.__releaseAgent === "function"', 'Held request missing')
click('button', 'New chat')
js('window.__releaseAgent()')
done()
assert not js("[...document.querySelectorAll('p')].some(p => p.textContent === 'Delayed original conversation reply.')")
assert not js('document.body.innerText.includes("Agent activity")')
assert profile() == initial
assert js("location.pathname === '/dashboard/chat'")
check('Switching chats cancels late farm changes and keeps the result in its original conversation')

cdp('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
wait('innerWidth === 390', 'Mobile viewport not applied')
assert js('document.documentElement.scrollWidth <= innerWidth + 1'), 'Mobile page overflows horizontally'
activate_tab(current_tab())
time.sleep(0.5)
capture_screenshot(str(artifacts / 'agent-mobile.png'))
check('390px advisor layout has no horizontal overflow')

fixture([
    {'type': 'update_profile', 'patch': {'upazila': 'Navigation saved area'}},
    {'type': 'open_page', 'page': 'crop-calendar'},
    {'type': 'open_page', 'page': 'weather'},
    {'type': 'open_page', 'page': 'crop-calendar'},
], 'Requested pages checked; farm change prepared.')
send('Set my upazila to Navigation saved area. Open the crop calendar, weather, then the crop calendar.')
wait("location.pathname === '/dashboard/crop-calendar'", 'Explicit open-page task did not navigate')
assert profile()['upazila'] == 'Navigation saved area'
navigations = js('window.__agentNavigations')
assert len(navigations) == 1, 'Agent navigated before success or more than once'
assert navigations[0]['path'] == '/dashboard/crop-calendar'
saved_chats = json.loads(navigations[0]['chats'])['sessions']
assert any(message['role'] == 'assistant' and
           'Requested pages checked; farm change prepared.' in message['content'] and
           'Saved in this browser:' in message['content'] and
           'Navigation saved area' in message['content']
           for session in saved_chats for message in session['messages'])
check('Explicit page task opens only the last requested page after saving its reply and farm receipt')
assert not js('window.__appErrors'), 'Browser runtime errors'
print('Artifacts: ' + str(artifacts), flush=True)
"""


def find_chromium(explicit: str | None) -> Path:
    if explicit:
        executable = Path(explicit)
        if executable.is_file():
            return executable
        raise FileNotFoundError(explicit)
    cache = Path(os.environ.get("LOCALAPPDATA", "")) / "ms-playwright"
    candidates = sorted(cache.glob("chromium-*/chrome-win64/chrome.exe"), reverse=True)
    if candidates:
        return candidates[0]
    for command in ("chromium", "chromium-browser", "google-chrome", "chrome"):
        candidate = shutil.which(command)
        if candidate:
            return Path(candidate)
    raise RuntimeError("Chromium not found; pass --executable with its path")


def run(base: str, executable: str | None) -> int:
    cli = shutil.which("browser-use")
    if not cli:
        raise RuntimeError("Install browser-use CLI before running this check")
    artifacts = Path(tempfile.mkdtemp(prefix="krishi-agent-browser-"))
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    log = (artifacts / "chromium.log").open("w", encoding="utf-8")
    browser = subprocess.Popen([
        str(find_chromium(executable)), "--headless=new", f"--remote-debugging-port={port}",
        f"--user-data-dir={artifacts / 'profile'}", "--no-first-run", "--no-default-browser-check",
        "--disable-background-networking", "--disable-component-update", "--disable-sync",
        "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "about:blank",
    ], stdout=log, stderr=log)
    try:
        endpoint = f"http://127.0.0.1:{port}"
        for _ in range(100):
            try:
                with urlopen(endpoint + "/json/version", timeout=0.3):
                    break
            except OSError:
                if browser.poll() is not None:
                    raise RuntimeError(f"Chromium exited; inspect {artifacts / 'chromium.log'}")
                time.sleep(0.1)
        else:
            raise RuntimeError("Chromium CDP endpoint did not start")
        script = CHECKS.replace("__BASE__", repr(base.rstrip("/"))).replace("__ARTIFACTS__", repr(str(artifacts))).replace("__INIT__", repr(INIT))
        environment = {**os.environ, "BU_CDP_URL": endpoint, "BU_NAME": "agent-test",
                       "BH_HOME": str(artifacts / "harness"), "BH_RECORD": "0", "BH_IDLE_TIMEOUT": "90",
                       "PYTHONIOENCODING": "utf-8"}
        result = subprocess.run([cli], input=script, text=True, encoding="utf-8", env=environment)
        return result.returncode
    finally:
        browser.terminate()
        try:
            browser.wait(timeout=10)
        except subprocess.TimeoutExpired:
            browser.kill()
            browser.wait(timeout=5)
        log.close()
        print(f"Browser artifacts: {artifacts}", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:8080")
    parser.add_argument("--executable", help="Optional Chromium executable")
    args = parser.parse_args()
    sys.exit(run(args.base_url, args.executable))
