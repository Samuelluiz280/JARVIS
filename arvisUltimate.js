import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Mic, Zap, Activity, Volume2, X } from 'lucide-react';

/* JARVIS ULTIMATE - Floating Interface
  Integrates Web Speech API (STT/TTS) + WebSocket + AudioContext
*/

const STYLES = `
  @keyframes spin-slow { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
  @keyframes ping-slow { 75%, 100% { transform: scale(2); opacity: 0; } }
  .glow-blue { box-shadow: 0 0 15px rgba(59, 130, 246, 0.5), 0 0 30px rgba(59, 130, 246, 0.3); }
  .glow-red { box-shadow: 0 0 20px rgba(239, 68, 68, 0.6), 0 0 40px rgba(239, 68, 68, 0.4); }
  .glow-cyan { box-shadow: 0 0 20px rgba(6, 182, 212, 0.6), 0 0 40px rgba(6, 182, 212, 0.4); }
  .jarvis-ring { border: 2px solid rgba(255,255,255,0.1); border-top: 2px solid currentColor; border-radius: 50%; }
`;

export default function JarvisUltimate() {
  // --- Estados do Sistema ---
  const [initialized, setInitialized] = useState(false);
  const [mode, setMode] = useState('IDLE'); // IDLE, LISTENING, PROCESSING, SPEAKING
  const [transcript, setTranscript] = useState('');
  const [lastResponse, setLastResponse] = useState('Sistemas Online');
  
  // --- Refs para Controle ---
  const wsRef = useRef(null);
  const wakeRecRef = useRef(null);
  const cmdRecRef = useRef(null);
  const widgetRef = useRef(null);
  const dragRef = useRef({ dragging: false, x: window.innerWidth - 140, y: window.innerHeight - 140, offX:0, offY:0 });
  const audioCtxRef = useRef(null);

  // --- 1. Inicialização e WebSocket ---
  const initSystem = () => {
    // Audio Context (precisa de clique para iniciar)
    audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
    
    // WebSocket
    connectWS();

    // Iniciar Wake Word Listener
    startWakeListening();
    
    setInitialized(true);
    playSound('startup');
    speak("Interface conectada. Aguardando comando.");
  };

  const connectWS = () => {
    // Altere para seu backend real se houver
    const ws = new WebSocket('ws://localhost:8080');
    ws.onopen = () => console.log('⚡ Jarvis: Link Neural (WS) Estabelecido');
    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.type === 'assistant') {
          processResponse(data.text);
        }
      } catch (e) { console.error(e); }
    };
    ws.onerror = () => console.log('WS Offline (Modo Standalone)');
    wsRef.current = ws;
  };

  // --- 2. Lógica de Áudio (SFX e TTS) ---
  const playSound = (type) => {
    if (!audioCtxRef.current) return;
    const ctx = audioCtxRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    
    if (type === 'startup') {
      osc.frequency.setValueAtTime(200, now);
      osc.frequency.exponentialRampToValueAtTime(800, now + 0.5);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.start(now);
      osc.stop(now + 0.5);
    } else if (type === 'listen') {
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(1200, now + 0.1);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  };

  const speak = (text) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel(); // Para qualquer fala anterior
    
    setMode('SPEAKING');
    setLastResponse(text);

    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'pt-BR';
    utter.rate = 1.1; // Um pouco mais rápido, mais natural
    utter.pitch = 0.9; // Voz levemente mais grave
    
    utter.onend = () => {
      setMode('IDLE');
      // Importante: Reiniciar escuta da wake word após falar
      startWakeListening();
    };
    
    window.speechSynthesis.speak(utter);
  };

  // --- 3. Reconhecimento de Voz (O Cérebro) ---
  
  // A. Wake Word "Jarvis"
  const startWakeListening = useCallback(() => {
    if (mode === 'LISTENING' || mode === 'PROCESSING') return;

    try {
      // Parar comando se estiver rodando
      if (cmdRecRef.current) cmdRecRef.current.abort();

      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) return;

      const rec = new SpeechRec();
      rec.lang = 'pt-BR';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (ev) => {
        for (let i = ev.resultIndex; i < ev.results.length; ++i) {
          const trans = ev.results[i][0].transcript.toLowerCase();
          if (trans.includes('jarvis')) {
            rec.abort(); // Para de ouvir a wake word imediatamente
            triggerActivation(); // Ativa modo comando
          }
        }
      };

      rec.onend = () => {
        // Reinicia se ainda estivermos em IDLE (para manter "always on")
        if (mode === 'IDLE' && initialized) {
          try { rec.start(); } catch(e){}
        }
      };

      wakeRecRef.current = rec;
      rec.start();
    } catch (e) {
      console.warn("Wake Rec Error:", e);
    }
  }, [mode, initialized]);

  // B. Ativação e Comando
  const triggerActivation = () => {
    setMode('LISTENING');
    playSound('listen');
    setTranscript('');
    
    // Pequeno delay para evitar pegar o som do próprio sistema ou eco
    setTimeout(() => {
      startCommandListening();
    }, 200);
  };

  const startCommandListening = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SpeechRec();
    rec.lang = 'pt-BR';
    rec.continuous = false;
    rec.interimResults = true;

    rec.onresult = (ev) => {
      const current = ev.results[0][0].transcript;
      setTranscript(current);
    };

    rec.onend = () => {
       // Se o reconhecimento acabou, verifica se temos texto
       // Se não temos texto (silêncio), volta pra IDLE
       // Se temos texto, processamos
    };

    // Usamos um evento customizado 'audiostart'/'end' se necessário, 
    // mas aqui vamos focar no resultado final
    rec.onspeechend = () => {
       rec.stop();
       setMode('PROCESSING');
    };

    // Quando temos o resultado final
    rec.onresult = (ev) => {
      if(ev.results[0].isFinal) {
        const cmd = ev.results[0][0].transcript;
        setTranscript(cmd);
        handleCommand(cmd);
      } else {
        setTranscript(ev.results[0][0].transcript);
      }
    }

    cmdRecRef.current = rec;
    rec.start();
  };

  // --- 4. Processamento de Comando ---
  const handleCommand = (cmd) => {
    // 1. Enviar para Backend (se conectado)
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'user', text: cmd }));
    } else {
      // 2. Fallback Local
      localBrain(cmd);
    }
  };

  const processResponse = (text) => {
    speak(text);
  };

  const localBrain = (cmd) => {
    const lower = cmd.toLowerCase();
    let reply = "Não entendi, senhor.";

    if (lower.includes('horas')) reply = `São exatamente ${new Date().toLocaleTimeString()}.`;
    else if (lower.includes('data') || lower.includes('dia')) reply = `Hoje é ${new Date().toLocaleDateString()}.`;
    else if (lower.includes('status')) reply = "Todos os sistemas operando com eficiência máxima.";
    else if (lower.includes('obrigado')) reply = "Às suas ordens.";
    else reply = `Você disse: ${cmd}. Sem conexão com a nuvem para processar.`;

    speak(reply);
  };


  // --- 5. Lógica de Arrastar (Draggable) ---
  useEffect(() => {
    const el = widgetRef.current;
    if (!el) return;

    const onDown = (e) => {
      dragRef.current.dragging = true;
      const rect = el.getBoundingClientRect();
      const cx = e.touches ? e.touches[0].clientX : e.clientX;
      const cy = e.touches ? e.touches[0].clientY : e.clientY;
      dragRef.current.offX = cx - rect.left;
      dragRef.current.offY = cy - rect.top;
    };
    const onMove = (e) => {
      if (!dragRef.current.dragging) return;
      const cx = e.touches ? e.touches[0].clientX : e.clientX;
      const cy = e.touches ? e.touches[0].clientY : e.clientY;
      const x = cx - dragRef.current.offX;
      const y = cy - dragRef.current.offY;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    };
    const onUp = () => { dragRef.current.dragging = false; };

    el.addEventListener('mousedown', onDown);
    el.addEventListener('touchstart', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchend', onUp);

    return () => {
      el.removeEventListener('mousedown', onDown);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [initialized]); // Só ativa drag depois de init

  // --- Renderização Visual ---
  if (!initialized) {
    return (
      <div className="fixed bottom-10 right-10 z-[99999]">
        <button 
          onClick={initSystem}
          className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 px-6 rounded-full shadow-lg glow-blue transition-all flex items-center gap-2"
        >
          <Zap size={20} /> INICIAR JARVIS
        </button>
      </div>
    );
  }

  // Definição de Cores Baseado no Modo
  const getColor = () => {
    switch(mode) {
      case 'LISTENING': return 'text-cyan-400 border-cyan-400 glow-cyan';
      case 'PROCESSING': return 'text-red-500 border-red-500 glow-red animate-pulse';
      case 'SPEAKING': return 'text-purple-400 border-purple-400 glow-purple animate-pulse';
      default: return 'text-blue-500 border-blue-500 glow-blue'; // IDLE
    }
  };

  return (
    <>
      <style>{STYLES}</style>
      <div 
        ref={widgetRef}
        className="fixed z-[99999]"
        style={{ 
          left: dragRef.current.x, 
          top: dragRef.current.y,
          cursor: 'move',
          touchAction: 'none'
        }}
      >
        {/* Container Principal */}
        <div className="relative group">
          
          {/* Círculo Animado Externo (Spin) */}
          <div 
            className={`absolute -inset-1 rounded-full opacity-40 jarvis-ring ${getColor()}`} 
            style={{ animation: mode === 'PROCESSING' ? 'spin-slow 1s linear infinite' : 'spin-slow 8s linear infinite' }}
          ></div>

          {/* Efeito de Ping (Onda) ao Ouvir */}
          {mode === 'LISTENING' && (
             <div className="absolute -inset-4 rounded-full bg-cyan-400 opacity-20 animate-ping"></div>
          )}

          {/* Núcleo Central */}
          <div className={`relative w-24 h-24 bg-gray-900 bg-opacity-90 backdrop-blur-md rounded-full border-2 flex flex-col items-center justify-center transition-all duration-300 ${getColor()}`}>
            
            {/* Ícone Central Dinâmico */}
            {mode === 'LISTENING' ? <Mic className="w-8 h-8 animate-bounce" /> :
             mode === 'SPEAKING' ? <Volume2 className="w-8 h-8" /> :
             mode === 'PROCESSING' ? <Activity className="w-8 h-8 animate-spin" /> :
             <div className="font-bold text-xl tracking-tighter">J.A.R.V.I.S</div>
            }
            
            <div className="text-[10px] mt-1 font-mono uppercase tracking-widest opacity-80">
              {mode}
            </div>
          </div>

          {/* Card de Transcrição (Aparece ao lado quando ativo) */}
          {(transcript || mode === 'SPEAKING') && (
            <div className="absolute left-28 top-0 w-64 bg-gray-900 bg-opacity-90 backdrop-blur border border-gray-700 p-3 rounded-lg text-sm text-cyan-100 shadow-xl pointer-events-none transition-all">
              <div className="font-bold text-gray-500 text-[10px] uppercase mb-1">
                {mode === 'SPEAKING' ? 'RESPOSTA DO SISTEMA' : 'COMANDO DE VOZ'}
              </div>
              {mode === 'SPEAKING' ? lastResponse : transcript}
            </div>
          )}
        </div>
      </div>
    </>
  );
}