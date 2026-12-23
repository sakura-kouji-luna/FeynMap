(() => {
  const $ = id => document.getElementById(id);
  function bind(state) {
    const input = $("feynmanInput"), mic = $("micBtn"), info = $("speechInfo");
    let session, utterance;
    const browserRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    function note(message, bad = false) {
      info.hidden = !message;
      info.textContent = message;
      info.dataset.error = String(bad);
    }
    function paint(active, ending = false) {
      mic.setAttribute("aria-pressed", String(active));
      $("micText").textContent = ending ? "整理语音…" : active ? "结束讲解" : "语音讲解";
      mic.disabled = ending;
      $("readBtn").disabled = active;
      input.readOnly = active;
      $("btnSendFeynman").disabled = active;
    }
    function release(s) {
      clearTimeout(s.timer);
      s.stream?.getTracks().forEach(t => t.stop());
      s.processor?.disconnect();
      s.source?.disconnect();
      if (s.ctx && s.ctx.state !== "closed") s.ctx.close().catch(() => {});
    }
    function finish(s, message, bad = false) {
      if (session !== s) return;
      session = null;
      release(s);
      s.cancel.abort();
      s.recognition?.abort();
      paint(false);
      note(message, bad);
    }
    function show(s, draft = "") {
      if (s !== session) return;
      input.value = s.base + s.text + draft;
      input.scrollTop = input.scrollHeight;
      input.dispatchEvent(new Event("input"));
    }
    function encode(samples) {
      const pcm = new Int16Array(samples.length);
      for (let i=0;i<samples.length;i++) pcm[i] = Math.round(Math.min(1, Math.max(-1,samples[i])) * 32767);
      const bytes = new Uint8Array(pcm.buffer);
      let str = "";
      for (let i=0;i<bytes.length;i+=8192) str += String.fromCharCode(...bytes.subarray(i,i+8192));
      return btoa(str);
    }
    const summary = s => s.text ? "转写完成，可以编辑后再发送。" : "没有听清，请靠近麦克风再试。";
    async function local(s) {
      const stream = await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,noiseSuppression:true,echoCancellation:true}});
      s.stream = stream;
      if (session !== s || s.ending) return release(s);
      const ctx = s.ctx = new AudioContext({sampleRate:16000});
      await ctx.audioWorklet.addModule("./pcm.js");
      if (session !== s || s.ending) return;
      const source = s.source = ctx.createMediaStreamSource(stream);
      const processor = s.processor = new AudioWorkletNode(ctx,"lesson-pcm");
      let samples = [], quiet = 0, heard = 0, backlog = 0;
      s.chain = Promise.resolve();
      s.flush = () => {
        if (heard < 1600) { samples = []; quiet = heard = 0; return; }
        const pcm = encode(samples);
        samples = []; quiet = heard = 0; backlog++;
        note("本机转写中 · 可继续讲解，首次加载稍慢");
        s.chain = s.chain.then(async () => {
          if (session !== s) return;
          const response = await fetch("/api/transcribe", {method:"POST",
            headers:{"Content-Type":"application/json"}, body:JSON.stringify({pcm,context:s.context}),
            signal:AbortSignal.any([s.cancel.signal,AbortSignal.timeout(45000)])});
          const data = await response.json();
          if (s !== session) return;
          if (!response.ok || !data.ok) throw Error("语音转写失败");
          s.text += data.text || "";
          if (data.text) show(s);
          if (!--backlog && !s.ending) note("正在聆听 · 停顿片刻即可看到下一句");
        }).catch(() => finish(s,"本机转写失败，已保留完成的文字。请检查模型或改用键盘。",true));
      };
      processor.port.onmessage = ({data}) => {
        if (s !== session || s.ending) return;
        let sum = 0;
        for (const v of data) sum += v*v;
        if (Math.sqrt(sum/data.length) > .009) {
          quiet = 0; heard += data.length;
        } else quiet += data.length;
        samples.push(...data);
        if (!heard && samples.length > 4800) samples.splice(0,1600);
        if ((quiet > 8800 && heard) || samples.length >= 128000) s.flush();
        if (backlog > 6) stop(s);
      };
      source.connect(processor);
      processor.connect(ctx.destination);
      stream.getAudioTracks()[0].onended = () => stop(s);
      await ctx.resume();
      if (session === s && !s.ending) note("正在聆听 · 本机识别，停顿后逐句转写");
    }
    function browser(s) {
      if (!browserRecognition) return finish(s,"当前浏览器没有听写功能。可使用本地服务或 Chrome / Edge。",true);
      const rec = s.recognition = new browserRecognition();
      rec.lang = "zh-CN"; rec.continuous = true; rec.interimResults = true;
      rec.onresult = e => {
        if (s !== session) return;
        let draft = "";
        for (let i=e.resultIndex;i<e.results.length;i++) {
          if (e.results[i].isFinal) s.text += e.results[i][0].transcript;
          else draft += e.results[i][0].transcript;
        }
        show(s,draft);
      };
      rec.onerror = e => finish(s, ({"not-allowed":"麦克风权限未开启，请在浏览器地址栏允许访问。",
        "audio-capture":"未找到可用麦克风。","no-speech":"没有检测到语音，请再试一次。",
        network:"浏览器听写服务无法连接，请使用本机语音版或键盘。"})[e.error] || "浏览器听写中断，可编辑已识别的文字。",true);
      rec.onend = () => finish(s,summary(s));
      rec.start();
      note("浏览器正在听写 · 识别服务可能联网");
    }
    async function stop(s) {
      if (session !== s || s.ending) return;
      s.ending = true;
      clearTimeout(s.timer);
      paint(true,true);
      if (s.recognition) {
        s.timer = setTimeout(() => finish(s,summary(s)),3500);
        s.recognition.stop();
      } else {
        release(s);
        s.flush?.();
        await s.chain;
        finish(s,summary(s));
      }
    }
    function silence() {
      if (utterance) {
        utterance = null;
        speechSynthesis.cancel();
        $("readBtn").textContent = "朗读提问";
      }
    }
    mic.onclick = async () => {
      if (session) return stop(session);
      if (!window.isSecureContext) return note("请通过 HTTPS 或 127.0.0.1 打开网页。",true);
      const node = state.graph?.nodes.find(n => n.id === state.selectedNodeId);
      if (!node) return;
      silence();
      const s = session = {base:input.value, text:"", cancel:new AbortController(),
        context:[node.label,...(node.keywords || [])].join("、")};
      paint(true); note("正在连接麦克风…");
      s.timer = setTimeout(() => stop(s),180000);
      try {
        if (state.localAI?.speech) await local(s);
        else browser(s);
      } catch (e) {
        finish(s,e.name === "NotAllowedError" ? "麦克风权限未开启，请在地址栏允许访问。" :
          "麦克风启动失败，请检查设备和浏览器权限。",true);
      }
    };
    $("readBtn").onclick = () => {
      if (utterance) return silence();
      if (!window.speechSynthesis) return note("此浏览器不支持朗读。",true);
      const msg = (state.chatHistories[state.selectedNodeId] || []).slice().reverse()
        .find(m => ["student","challenge"].includes(m.role));
      if (!msg) return;
      const u = utterance = new SpeechSynthesisUtterance(msg.content);
      u.lang = "zh-CN"; u.rate = 1;
      u.onend = u.onerror = () => {
        if (utterance === u) { utterance = null; $("readBtn").textContent = "朗读提问"; }
      };
      $("readBtn").textContent = "停止朗读";
      speechSynthesis.speak(u);
    };
    function reset() { silence(); if (session) finish(session,""); else note(""); }
    window.addEventListener("pagehide",reset);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && session) stop(session);
    });
    return {reset, active:() => Boolean(session)};
  }
  window.FeynSpeech = {bind};
})();
