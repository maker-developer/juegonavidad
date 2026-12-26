import { memo } from 'react';

export type Mood = 'pilla' | 'feliz' | 'susto' | 'duerme';
const INK = '#1b1540';
const line = { fill: 'none', stroke: INK, strokeLinecap: 'round' as const };

/** La cotorra, viva: parpadea, mira a donde pasa algo y cambia de cara. `look` va de −1 a 1 en cada eje. */
export const Cotorra = memo(function Cotorra({ mood = 'pilla', look = [0, 0] }: { mood?: Mood; look?: [number, number] }) {
  const open = mood === 'feliz' || mood === 'susto';
  return (
    <svg className={`cotorra ${mood}`} viewBox="28 0 352 400" aria-hidden focusable="false">
      <path className="cresta" d="M172 72 C150 40 160 18 176 10 C178 32 186 44 198 54 C196 30 208 8 226 4 C222 28 226 42 232 54 C242 40 256 32 270 34 C258 48 250 60 246 78 Z" fill="#0E7E49" />
      <path d="M46 400 C46 326 84 292 92 236 C74 128 128 56 204 56 C284 56 334 128 316 236 C324 292 362 326 362 400 Z" fill="#1DB36B" />
      <path d="M112 108 C128 82 156 68 190 66" fill="none" stroke="#6fe0a5" strokeWidth="9" strokeLinecap="round" opacity=".55" />
      <path d="M46 400 C46 336 74 304 88 262 C112 300 116 352 108 400 Z" fill="#0E7E49" /><path d="M362 400 C362 336 334 304 320 262 C296 300 292 352 300 400 Z" fill="#0E7E49" />
      <path d="M46 400 C47 380 52 362 58 348 C76 360 84 380 84 400Z" fill="#2F6BFF" /><path d="M362 400 C361 380 356 362 350 348 C332 360 324 380 324 400Z" fill="#2F6BFF" />
      <path d="M120 236 C122 214 150 206 204 206 C258 206 286 214 288 236 C292 336 250 374 204 374 C158 374 116 336 120 236Z" fill="#FF4F64" />
      <g fill="none" stroke="#D93450" strokeWidth="7" strokeLinecap="round"><path d="M158 322 q12 12 24 0" /><path d="M226 322 q12 12 24 0" /><path d="M192 348 q12 12 24 0" /></g>
      <g className="cara">
        <path d="M112 128 C124 72 284 72 296 128 C304 190 262 214 204 206 C146 214 104 190 112 128Z" fill="#fff" />
        <circle cx="150" cy="166" r="46" fill="#fff" /><circle cx="256" cy="166" r="46" fill="#fff" />
        {mood === 'feliz' ? <path d="M126 178 Q150 146 174 178M232 178 Q256 146 280 178" {...line} strokeWidth="12" />
          : mood === 'duerme' ? <><g fill="#159A5B"><circle cx="150" cy="166" r="42" /><circle cx="256" cy="166" r="42" /></g><path d="M122 174 Q150 202 178 174M228 174 Q256 202 284 174" {...line} strokeWidth="11" /></> : (
          <>
            <g className="ojos" style={{ transform: `translate(${look[0] * 15}px, ${look[1] * 13}px)` }}>
              {mood === 'susto' ? <><circle cx="150" cy="168" r="10" fill={INK} /><circle cx="256" cy="168" r="10" fill={INK} /></> : (
                <><circle cx="152" cy="172" r="17" fill={INK} /><circle cx="158" cy="165" r="6" fill="#fff" /><circle cx="258" cy="172" r="17" fill={INK} /><circle cx="264" cy="165" r="6" fill="#fff" /></>
              )}
            </g>
            {mood === 'pilla' && <><path d="M106 160 A46 46 0 0 1 196 154 Z" fill="#159A5B" /><path d="M212 146 A46 46 0 0 1 298 146 Z" fill="#159A5B" /></>}
            <g className="parpados" fill="#159A5B"><circle cx="150" cy="166" r="42" /><circle cx="256" cy="166" r="42" /></g>
          </>
        )}
        <g fill="none" stroke={INK} strokeWidth="13"><circle cx="150" cy="166" r="46" /><circle cx="256" cy="166" r="46" /><path d="M194 158 Q203 148 212 158" /><path d="M104 160 L88 152M302 160 L320 152" strokeLinecap="round" /></g>
        <path d="M122 150a32 32 0 0 1 14-16M228 150a32 32 0 0 1 14-16" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity=".7" />
        <path className="cejas" d={mood === 'feliz' ? 'M106 98 Q146 72 186 98M220 98 Q260 72 300 98' : mood === 'susto' ? 'M106 108 Q140 80 182 84M224 84 Q266 80 300 108' : mood === 'duerme' ? 'M108 110 Q146 92 184 104M222 104 Q260 92 298 110' : 'M104 112 Q142 96 184 116M222 88 Q262 62 304 92'} {...line} strokeWidth="12" />
        {open ? (
          <><path d="M164 252 C166 306 184 336 204 336 C224 336 242 306 244 252 Z" fill="#E0A63C" /><path d="M174 252 C176 296 190 318 204 318 C218 318 232 296 234 252 Z" fill="#7A1836" /><path d="M186 306 Q204 284 222 306 Q214 318 204 318 Q194 318 186 306Z" fill="#FF7B8A" /></>
        ) : <path d="M182 262 Q204 300 226 262 Z" fill="#D79E3F" />}
        <path d="M204 186 C238 186 254 208 250 236 C246 262 222 272 204 296 C186 272 162 262 158 236 C154 208 170 186 204 186Z" fill="#FFD277" /><path d="M204 186 C224 186 238 194 245 206 C226 200 182 200 163 206 C170 194 184 186 204 186Z" fill="#FFE9B5" />
        <circle cx="190" cy="214" r="4.5" fill={INK} /><circle cx="218" cy="214" r="4.5" fill={INK} />
      </g>
      {mood === 'duerme' && <g className="zetas" fill="#fff" stroke={INK} strokeWidth="13" strokeLinejoin="round" paintOrder="stroke"><text x="296" y="112" fontSize="44">z</text><text x="318" y="78" fontSize="56">z</text><text x="330" y="36" fontSize="66">Z</text></g>}
      {mood === 'susto' && <path className="gota" d="M330 92 C330 92 350 122 350 136 A20 20 0 0 1 310 136 C310 122 330 92 330 92Z" fill="#7FD4F5" />}
    </svg>
  );
});
