import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Units } from '../../types'
import { kgToLb, shortDate } from '../../utils/format'
import { useColors, type Palette } from '../../utils/theme'

// Charts draw with real colour values from the current theme (SVG attributes can't rely on CSS variables)
const axis = (C: Palette) => ({ stroke: C.dim, fontSize: 11, tickLine: false, axisLine: false }) as const
const grid = (C: Palette) => <CartesianGrid stroke={C.tint} strokeOpacity={0.06} vertical={false} />
const VAR_TO_PALETTE: Record<string, keyof Palette> = { lime: 'lime', sky: 'sky', amber: 'amber', moss: 'moss', fg: 'fg', coral: 'coral', violet: 'violet' }

/** A colour that may be written as a theme variable (rgb(var(--lime))), as a value an SVG attribute accepts. */
export function paint(c: string, C: Palette) {
  const m = c.match(/var\(--([a-z]+)\)/)
  return m && VAR_TO_PALETTE[m[1]] ? C[VAR_TO_PALETTE[m[1]]] : c
}

function Tip({ active, payload, label, unit, fmt }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-ink-850/95 px-3 py-2 text-xs shadow-pop backdrop-blur">
      <p className="mb-1 text-fg-dim">{fmt ? fmt(label) : label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} className="flex items-center gap-2 font-medium text-fg">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color || p.fill || p.stroke }} />
          {p.name}: <span className="tabular-nums">{typeof p.value === 'number' ? Math.round(p.value * 10) / 10 : p.value}{unit}</span>
        </p>
      ))}
    </div>
  )
}

/** Axis dates: "Dec 3" for spans under ~10 months, "Dec '25" for longer ones so the year is visible. */
export function dateTick(dates: string[]) {
  if (dates.length < 2) return shortDate
  const span = (Date.parse(dates[dates.length - 1]) - Date.parse(dates[0])) / 864e5
  if (span < 300) return shortDate
  return (d: string) => { const t = new Date(d + 'T12:00'); return `${t.toLocaleDateString(undefined, { month: 'short' })} '${String(t.getFullYear()).slice(2)}` }
}

/** Evenly spaced, round tick values covering [lo, hi] (avoids uneven labels like 86, 81, 78, 75). */
function niceTicks(lo: number, hi: number, count = 4) {
  const span = Math.max(hi - lo, 1e-6)
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(x => x >= raw) ?? raw
  const start = Math.floor(lo / step) * step, end = Math.ceil(hi / step) * step
  const ticks: number[] = []
  for (let v = start; v <= end + step / 2; v += step) ticks.push(+v.toFixed(2))
  return { ticks, domain: [start, end] as [number, number] }
}

export function WeightChart({ data, target, units, height = 240 }: { data: { date: string; weight_kg: number }[]; target?: number; units: Units; height?: number }) {
  const C = useColors()
  const AXIS = axis(C)
  const GRID = grid(C)
  const conv = (v: number) => (units === 'imperial' ? +kgToLb(v).toFixed(1) : v)
  const rows = data.map(d => ({ date: d.date, weight: conv(d.weight_kg) }))
  const vals = rows.map(r => r.weight).concat(target ? [conv(target)] : [])
  const lo = Math.floor(Math.min(...vals) - 1), hi = Math.ceil(Math.max(...vals) + 1)
  const u = units === 'imperial' ? ' lb' : ' kg'
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={rows} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
        <defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.lime} stopOpacity={0.35} /><stop offset="1" stopColor={C.lime} stopOpacity={0} /></linearGradient></defs>
        {GRID}
        <XAxis dataKey="date" {...AXIS} tickFormatter={dateTick(rows.map(r => r.date))} minTickGap={28} />
        <YAxis {...AXIS} domain={niceTicks(lo, hi).domain} ticks={niceTicks(lo, hi).ticks} width={44} />
        <Tooltip content={<Tip unit={u} fmt={shortDate} />} cursor={{ stroke: C.lime, strokeOpacity: 0.3 }} />
        {target && <ReferenceLine y={conv(target)} stroke={C.moss} strokeDasharray="5 5" label={{ value: 'Target', fill: C.moss, fontSize: 11, position: 'insideTopRight' }} />}
        <Area type="monotone" dataKey="weight" name="Weight" stroke={C.lime} strokeWidth={2.2} fill="url(#wg)" dot={false} activeDot={{ r: 4, fill: C.lime, stroke: C.ink, strokeWidth: 2 }} animationDuration={900} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function CaloriesChart({ data, target, height = 220 }: { data: { date: string; calories: number }[]; target: number; height?: number }) {
  const C = useColors()
  const AXIS = axis(C)
  const GRID = grid(C)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="calOk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.mossLight} /><stop offset="1" stopColor={C.mossDeep} stopOpacity={0.7} /></linearGradient>
          <linearGradient id="calHi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.amberLight} /><stop offset="1" stopColor={C.amber} stopOpacity={0.6} /></linearGradient>
        </defs>
        {GRID}
        <XAxis dataKey="date" {...AXIS} tickFormatter={d => new Date(d + 'T00:00').toLocaleDateString(undefined, { weekday: 'narrow' })} />
        <YAxis {...AXIS} width={40} />
        <Tooltip content={<Tip unit=" kcal" fmt={shortDate} />} cursor={{ fill: C.tint, fillOpacity: 0.03 }} />
        <ReferenceLine y={target} stroke={C.lime} strokeOpacity={0.6} strokeDasharray="4 4" />
        <Bar dataKey="calories" name="Calories" radius={[6, 6, 2, 2]} maxBarSize={26} animationDuration={900}>
          {data.map(d => <Cell key={d.date} fill={d.calories === 0 ? C.line : d.calories > target * 1.1 ? 'url(#calHi)' : 'url(#calOk)'} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function ProteinChart({ data, target, height = 200 }: { data: { date: string; protein_g: number; entries?: number }[]; target: number; height?: number }) {
  const C = useColors()
  const AXIS = axis(C)
  const GRID = grid(C)
  // days with nothing logged are gaps, not zero intake
  const rows = data.map(d => ({ ...d, protein_g: d.entries === 0 ? null : d.protein_g }))
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={rows} margin={{ top: 10, right: 8, left: -10, bottom: 0 }}>
        {GRID}
        <XAxis dataKey="date" {...AXIS} tickFormatter={shortDate} minTickGap={24} />
        <YAxis {...AXIS} width={40} />
        <Tooltip content={<Tip unit=" g" fmt={shortDate} />} />
        <ReferenceLine y={target} stroke={C.lime} strokeOpacity={0.5} strokeDasharray="4 4" />
        <Line type="monotone" dataKey="protein_g" name="Protein" stroke={C.sky} strokeWidth={2.2} dot={{ r: 2.5, fill: C.sky }} connectNulls={false} animationDuration={900} />
      </LineChart>
    </ResponsiveContainer>
  )
}

export function ActivityChart({ data, height = 200, dataKey = 'workouts', xKey = 'day' }: { data: any[]; height?: number; dataKey?: string; xKey?: string }) {
  const C = useColors()
  const AXIS = axis(C)
  const GRID = grid(C)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
        <defs><linearGradient id="actOn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.limeLight} /><stop offset="1" stopColor={C.limeDeep} stopOpacity={0.75} /></linearGradient></defs>
        {GRID}
        <XAxis dataKey={xKey} {...AXIS} tickFormatter={xKey === 'week_start' ? shortDate : undefined} />
        <YAxis {...AXIS} allowDecimals={false} width={36} domain={[0, Math.max(2, ...data.map(d => Number(d[dataKey]) || 0))]}
          ticks={Array.from({ length: Math.max(2, ...data.map(d => Number(d[dataKey]) || 0)) + 1 }, (_, i) => i)} />
        <Tooltip content={<Tip fmt={xKey === 'week_start' ? (l: string) => `Week of ${shortDate(l)}` : undefined} />} cursor={{ fill: C.tint, fillOpacity: 0.03 }} />
        <Bar dataKey={dataKey} name="Workouts" radius={[6, 6, 2, 2]} maxBarSize={30} animationDuration={900}>
          {data.map((d, i) => <Cell key={i} fill={d[dataKey] > 0 ? 'url(#actOn)' : C.line} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function MacroDonut({ protein, carbs, fat, size = 150, calories }: { protein: number; carbs: number; fat: number; size?: number; calories?: number }) {
  const C = useColors()
  const data = [{ name: 'Protein', value: protein * 4, c: C.lime }, { name: 'Carbs', value: carbs * 4, c: C.sky }, { name: 'Fat', value: fat * 9, c: C.amber }]
  const total = data.reduce((s, d) => s + d.value, 0)
  return (
    <div style={{ width: size, height: size }} className="relative">
      <ResponsiveContainer>
        <PieChart>
          <Pie data={total ? data : [{ name: 'Empty', value: 1, c: C.line }]} dataKey="value" innerRadius="70%" outerRadius="100%" paddingAngle={total ? 3 : 0} stroke="none" animationDuration={900}>
            {(total ? data : [{ c: C.line }]).map((d: any, i) => <Cell key={i} fill={d.c} />)}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="absolute inset-0 flex flex-col items-center justify-center"><p className="score text-[30px]">{Math.round(calories ?? total)}</p><p className="mt-1 text-[11px] text-fg-dim">kcal</p></div>
    </div>
  )
}

export function MeasureChart({ data, keys, height = 220 }: { data: any[]; keys: [string, string, string][]; height?: number }) {
  const C = useColors()
  const AXIS = axis(C)
  const GRID = grid(C)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
        {GRID}
        <XAxis dataKey="recorded_on" {...AXIS} tickFormatter={shortDate} minTickGap={24} />
        <YAxis {...AXIS} width={48} domain={['auto', 'auto']} allowDecimals={false} />
        <Legend iconType="plainline" iconSize={14} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} formatter={v => <span style={{ color: C.muted }}>{v}</span>} />
        <Tooltip content={<Tip unit=" cm" fmt={shortDate} />} />
        {keys.map(([k, n, c]) => <Line key={k} type="monotone" dataKey={k} name={n} stroke={paint(c, C)} strokeWidth={2} dot={{ r: 2.5 }} connectNulls animationDuration={900} />)}
      </LineChart>
    </ResponsiveContainer>
  )
}

/** One lift over time. Personal records get a filled lime dot; the tooltip shows the set behind each point. */
export function LiftChart({ data, unit, weighted, height = 240 }: { data: { date: string; value: number; label: string; pr: boolean }[]; unit: string; weighted: boolean; height?: number }) {
  const C = useColors()
  const AXIS = axis(C)
  const GRID = grid(C)
  const vals = data.map(d => d.value)
  const pad = Math.max(1, (Math.max(...vals) - Math.min(...vals)) * 0.15)
  const { ticks, domain } = niceTicks(Math.max(0, Math.min(...vals) - pad), Math.max(...vals) + pad)
  const dot = (p: any) => {
    const pr = p.payload?.pr
    return <circle key={p.payload?.date} cx={p.cx} cy={p.cy} r={pr ? 5 : 3} fill={pr ? C.lime : C.ink} stroke={C.lime} strokeWidth={pr ? 0 : 1.5} />
  }
  const tip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null
    const d = payload[0].payload
    return (
      <div className="rounded-xl border border-line bg-ink-850/95 px-3 py-2 text-xs shadow-pop">
        <p className="text-fg-dim">{shortDate(d.date)}{d.pr && <span className="ml-1.5 font-semibold text-lime">Personal record</span>}</p>
        <p className="mt-0.5 font-medium text-fg">{d.label}</p>
        {weighted && <p className="text-fg-muted">Est. 1-rep max <span className="tabular-nums text-fg">{d.value} {unit}</span></p>}
      </div>
    )
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 12, right: 12, left: -14, bottom: 0 }}>
        {GRID}
        <XAxis dataKey="date" {...AXIS} tickFormatter={dateTick(data.map(d => d.date))} minTickGap={28} />
        <YAxis {...AXIS} domain={domain} ticks={ticks} width={44} />
        <Tooltip content={tip} cursor={{ stroke: C.lime, strokeOpacity: 0.3 }} />
        <Line type="monotone" dataKey="value" stroke={C.lime} strokeWidth={2.2} dot={dot} activeDot={{ r: 6, fill: C.lime, stroke: C.ink, strokeWidth: 2 }} animationDuration={700} />
      </LineChart>
    </ResponsiveContainer>
  )
}

/** One value over time (a health measure). A dashed line marks the average. */
export function TrendChart({ data, unit, average, height = 220 }: { data: { date: string; value: number }[]; unit: string; average?: number; height?: number }) {
  const C = useColors()
  const AXIS = axis(C)
  const GRID = grid(C)
  const vals = data.map(d => d.value)
  const pad = Math.max((Math.max(...vals) - Math.min(...vals)) * 0.15, Math.abs(Math.max(...vals)) * 0.02, 0.5)
  const { ticks, domain } = niceTicks(Math.min(...vals) - pad, Math.max(...vals) + pad)
  const u = unit ? ` ${unit}` : ''
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 12, right: 12, left: -14, bottom: 0 }}>
        {GRID}
        <XAxis dataKey="date" {...AXIS} tickFormatter={dateTick(data.map(d => d.date))} minTickGap={28} />
        <YAxis {...AXIS} domain={domain} ticks={ticks} width={48} tickFormatter={(v: number) => v.toLocaleString()} />
        <Tooltip content={<Tip unit={u} fmt={shortDate} />} cursor={{ stroke: C.lime, strokeOpacity: 0.3 }} />
        {average != null && <ReferenceLine y={average} stroke={C.moss} strokeDasharray="5 5" label={{ value: 'Average', fill: C.moss, fontSize: 11, position: 'insideTopRight' }} />}
        <Line type="monotone" dataKey="value" name="Reading" stroke={C.lime} strokeWidth={2.2} dot={data.length <= 60 ? { r: 2.5, fill: C.lime, strokeWidth: 0 } : false} activeDot={{ r: 5, fill: C.lime, stroke: C.ink, strokeWidth: 2 }} animationDuration={700} />
      </LineChart>
    </ResponsiveContainer>
  )
}

/** A bar per week (workouts, sets or weight moved), for the long-range training view. */
export function WeeklyBarChart({ data, dataKey, name, unit = '', height = 220 }: { data: { week_start: string }[]; dataKey: string; name: string; unit?: string; height?: number }) {
  const C = useColors()
  const AXIS = axis(C)
  const GRID = grid(C)
  const max = Math.max(1, ...data.map(d => Number((d as Record<string, unknown>)[dataKey]) || 0))
  const { ticks, domain } = niceTicks(0, max, 4)
  const compact = (v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v))
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
        <defs><linearGradient id="wkOn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.limeLight} /><stop offset="1" stopColor={C.limeDeep} stopOpacity={0.75} /></linearGradient></defs>
        {GRID}
        <XAxis dataKey="week_start" {...AXIS} tickFormatter={dateTick(data.map(d => d.week_start))} minTickGap={24} />
        <YAxis {...AXIS} width={44} domain={domain} ticks={ticks} tickFormatter={compact} />
        <Tooltip content={<Tip unit={unit ? ` ${unit}` : ''} fmt={(l: string) => `Week of ${shortDate(l)}`} />} cursor={{ fill: C.tint, fillOpacity: 0.03 }} />
        <Bar dataKey={dataKey} name={name} radius={[5, 5, 2, 2]} maxBarSize={26} animationDuration={700}>
          {data.map((d, i) => <Cell key={i} fill={Number((d as Record<string, unknown>)[dataKey]) > 0 ? 'url(#wkOn)' : C.line} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
