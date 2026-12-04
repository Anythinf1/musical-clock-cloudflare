"use client";
import { memo, useEffect, useState, type ReactNode, type RefObject } from "react";
function AnalogClock({offset,children,ticking=true}:{offset:RefObject<number>;children?:ReactNode;ticking?:boolean}) {
  const [now,setNow]=useState<number|null>(null);
  useEffect(()=>{const tick=()=>setNow(Date.now()+offset.current);tick();const timer=setInterval(tick,50);return()=>clearInterval(timer);},[offset]);
  const date=now ? new Date(now):null;
  const seconds=date ? date.getSeconds()+date.getMilliseconds()/1000:0;
  const minutes=(date?.getMinutes()??0)+seconds/60;
  const hours=(date?.getHours()??0)%12+minutes/60;
  return (
      <div className="clock">
        <svg className="clock-face" viewBox="0 0 500 500" role="img" aria-label={date ? `Current time ${date.toLocaleTimeString()}` : "Clock loading"}>
          <circle className="dial" cx="250" cy="250" r="241" />
          {Array.from({length:60}, (_, i) => <line key={i} className={i % 5 ? "tick minor" : "tick"} x1="250" x2="250" y1="23" y2={i % 5 ? "29" : "37"} transform={`rotate(${i * 6} 250 250)`} />)}
          {Array.from({length:12}, (_, i) => { const angle = (i + 1) * Math.PI / 6; return <text className="numeral" key={i} x={250 + 181 * Math.sin(angle)} y={250 - 181 * Math.cos(angle)}>{i + 1}</text>; })}
        </svg>
        {children}
        <svg className="clock-hands" viewBox="0 0 500 500" aria-hidden="true">
          <line className="hand hand-outline hour-outline" x1="250" y1="268" x2="250" y2="135" transform={`rotate(${hours * 30} 250 250)`} />
          <line className="hand hour" x1="250" y1="268" x2="250" y2="135" transform={`rotate(${hours * 30} 250 250)`} />
          <line className="hand hand-outline minute-outline" x1="250" y1="275" x2="250" y2="69" transform={`rotate(${minutes * 6} 250 250)`} />
          <line className="hand minute" x1="250" y1="275" x2="250" y2="69" transform={`rotate(${minutes * 6} 250 250)`} />
          <g transform={`rotate(${(ticking?Math.floor(seconds):seconds) * 6} 250 250)`}>
            <g key={now===null?0:Math.floor(now/1000)} className={ticking?"second-settle":undefined}><line className="hand second" x1="250" y1="288" x2="250" y2="50" /></g>
          </g>
          <circle cx="250" cy="250" r="7" fill="var(--red)"/><circle cx="250" cy="250" r="2.5" fill="var(--paper)" />
        </svg>
      </div>
  );
}
export default memo(AnalogClock);
