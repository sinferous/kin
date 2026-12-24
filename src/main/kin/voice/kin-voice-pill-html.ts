// Kin voice: the pill's page. Same look as Kin Notch: a black pill, white words, cobalt when live.
export const KIN_VOICE_PILL_HTML = `<!doctype html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>Kin voice</title>
<style>
*{box-sizing:border-box;margin:0}
html,body{height:100%;background:transparent;overflow:hidden;cursor:default;user-select:none;
font-family:"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;color:#fff}
#pill{position:relative;overflow:hidden;width:fit-content;min-width:220px;max-width:440px;margin:0 auto;
padding:12px 22px 13px;border-radius:0 0 24px 24px;background:linear-gradient(180deg,#121419 0,#050608 40px)}
#top{display:flex;align-items:center;gap:9px;font-size:12px;color:rgba(255,255,255,.62);white-space:nowrap}
#dot{width:8px;height:8px;border-radius:50%;background:#8fa3ee;flex:none}
[data-phase=listening] #dot{background:#fff;box-shadow:0 0 0 4px #2a4bd7}
[data-phase=sent] #dot{background:#5fd38d}
[data-phase=error] #dot,[data-phase=held] #dot{background:#f2b84b}
#words{margin-top:5px;font-size:14px;font-weight:600;line-height:1.35;overflow:hidden;display:flex;
flex-direction:column;justify-content:flex-end;max-height:38px}
#words:empty{display:none}
#bar{position:absolute;left:0;bottom:0;height:3px;width:100%;background:#8fa3ee;transform-origin:0 50%;transform:scaleX(0)}
</style></head><body>
<div id="pill"><div id="top"><span id="dot"></span><span id="label"></span></div>
<div id="words"></div><div id="bar"></div></div>
<script>
var LABELS={listening:'Listening',finishing:'Got it',countdown:'Sending',sent:'Sent',held:'Not sent',cancelled:'Cancelled',error:'Voice'}
var last=''
window.show=function(s){
  var to=s.chat&&s.phase!=='error'&&s.phase!=='cancelled'?(s.phase==='listening'?' for ':' to ')+s.chat:''
  if(s.phase==='held')to=''
  document.body.dataset.phase=s.phase
  document.getElementById('label').textContent=LABELS[s.phase]+to+(s.phase==='countdown'?'. Esc to stop':'')
  var words=document.getElementById('words');words.textContent=''
  if(s.text){var line=document.createElement('div');line.textContent=s.text;words.appendChild(line)}
  var bar=document.getElementById('bar')
  if(s.phase!==last){
    bar.getAnimations().forEach(function(a){a.cancel()})
    if(s.phase==='countdown')bar.animate([{transform:'scaleX(1)'},{transform:'scaleX(0)'}],{duration:s.ms||3000,fill:'forwards'})
  }
  last=s.phase
}
</script></body></html>`
