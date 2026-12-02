import type { QuestionFigure } from '../lib/question'

function Label({ x, y, children }: { x: number; y: number; children: string }) {
  return <text x={x} y={y} textAnchor="middle" dominantBaseline="central">{children}</text>
}

function cm(value: number | null) {
  return value === null ? '？' : `${value} cm`
}

function Altitude({ x, top, bottom, value }: { x: number; top: number; bottom: number; value: number | null }) {
  const middle = (top + bottom) / 2
  return <>
    <path className="geometry-figure-dotted" d={`M${x} ${top} V${middle - 10} M${x} ${middle + 10} V${bottom}`} />
    <Label x={x} y={middle}>{cm(value)}</Label>
  </>
}

function Dimension({ path, x, y, value }: { path: string; x: number; y: number; value: number | null }) {
  return <>
    <path className="geometry-figure-dimension" d={path} />
    <Label x={x} y={y}>{cm(value)}</Label>
  </>
}

function Box({ figure }: { figure: Extract<QuestionFigure, { kind: 'cuboid' | 'cube' }> }) {
  if (figure.kind === 'cube') {
    return <>
      <path d="M92 51 H176 L208 25 H124 Z M92 51 V135 H176 L208 109 V25 M176 51 V135" />
      <Dimension path="M92 138 v6 m0 -3 H176 m0 -3 v6" x={134} y={153} value={figure.params.side} />
    </>
  }

  const { params } = figure
  return <>
    <path d="M65 57 H183 L229 27 H111 Z M65 57 V129 H183 L229 99 V27 M183 57 V129" />
    {params.height === null ? <>
      <Label x={170} y={14}>{`底面積 ${params.baseArea} cm²`}</Label>
      <Dimension path="M52 57 h6 m-3 0 V129 m-3 0 h6" x={29} y={93} value={params.height} />
      <Label x={145} y={149}>{`体積 ${params.volume} cm³`}</Label>
    </> : <>
      <Dimension path="M65 134 v6 m0 -3 H183 m0 -3 v6" x={124} y={151} value={params.width} />
      <Dimension path="M52 57 h6 m-3 0 V129 m-3 0 h6" x={26} y={93} value={params.height} />
      <Dimension path="M48 57 L94 27 M46 54 l4 6 M92 24 l4 6" x={52} y={23} value={params.length} />
    </>}
  </>
}

function Shape({ figure }: { figure: QuestionFigure }) {
  switch (figure.kind) {
    case 'rectangle':
      return <>
        <rect x="73" y="32" width="154" height="96" rx="3" />
        <Label x={44} y={80}>{cm(figure.params.length)}</Label>
        <Label x={150} y={145}>{cm(figure.params.width)}</Label>
        {'area' in figure.params && <Label x={150} y={80}>{`面積 ${figure.params.area} cm²`}</Label>}
      </>
    case 'square':
      return <>
        <rect x="102" y="29" width="96" height="96" rx="3" />
        <Label x={150} y={143}>{cm(figure.params.side)}</Label>
      </>
    case 'triangle':
      return <>
        <path d="M61 125 L145 30 L239 125 Z" />
        <Altitude x={145} top={30} bottom={125} value={figure.params.height} />
        <Label x={150} y={143}>{cm(figure.params.base)}</Label>
        {'area' in figure.params && <Label x={228} y={49}>{`面積 ${figure.params.area} cm²`}</Label>}
      </>
    case 'parallelogram':
      return <>
        <path d="M53 125 L107 34 H247 L193 125 Z" />
        <Altitude x={107} top={34} bottom={125} value={figure.params.height} />
        <Label x={123} y={143}>{cm(figure.params.base)}</Label>
      </>
    case 'trapezoid': {
      const { top, bottom, height, prismHeight } = figure.params
      if (prismHeight !== undefined) {
        return <>
          <path d="M77 89 L119 37 H192 L232 89 Z M77 89 V133 H232 V89" />
          <path className="geometry-figure-dotted" d="M95 111 L113 89 M197 89 L232 133" />
          <Dimension path="M65 37 h6 m-3 0 V89 m-3 0 h6" x={34} y={63} value={height} />
          <Label x={155} y={22}>{cm(top)}</Label>
          <Dimension path="M77 137 v6 m0 -3 H232 m0 -3 v6" x={155} y={153} value={bottom} />
          <Dimension path="M239 89 h6 m-3 0 V133 m-3 0 h6" x={272} y={111} value={prismHeight} />
        </>
      }
      return <>
        <path d="M49 125 L106 36 H194 L251 125 Z" />
        <Altitude x={106} top={36} bottom={125} value={height} />
        <Label x={150} y={20}>{cm(top)}</Label>
        <Label x={150} y={143}>{cm(bottom)}</Label>
      </>
    }
    case 'circle':
      return <>
        <circle cx="150" cy="80" r="57" />
        <path d="M150 80 H207" />
        <circle className="geometry-figure-center" cx="150" cy="80" r="2.5" />
        <Label x={177} y={66}>{cm(figure.params.radius)}</Label>
        {'area' in figure.params && <Label x={150} y={150}>{`面積 ${figure.params.area} cm²`}</Label>}
      </>
    case 'cuboid':
    case 'cube':
      return <Box figure={figure} />
    case 'triangularPrism': {
      const { base, height, prismHeight } = figure.params
      return <>
        <path d="M73 90 L148 24 L223 90 Z M73 90 V134 H223 V90" />
        <path className="geometry-figure-dotted" d="M148 90 V68 M73 134 L148 68 L223 134" />
        <Dimension path="M60 24 h6 m-3 0 V90 m-3 0 h6" x={32} y={57} value={height} />
        <Dimension path="M73 138 v6 m0 -3 H223 m0 -3 v6" x={148} y={153} value={base} />
        <Dimension path="M230 90 h6 m-3 0 V134 m-3 0 h6" x={266} y={112} value={prismHeight} />
        {'volume' in figure.params && <Label x={230} y={25}>{`体積 ${figure.params.volume} cm³`}</Label>}
      </>
    }
    case 'cylinder': {
      const { radius, height } = figure.params
      return <>
        <path d="M83 56 V117 A67 17 0 0 0 217 117 V56" />
        <path className="geometry-figure-dotted" d="M83 117 A67 17 0 0 1 217 117" />
        <ellipse cx="150" cy="56" rx="67" ry="17" />
        <circle className="geometry-figure-center" cx="150" cy="56" r="2.5" />
        <Dimension path="M150 23 v6 m0 -3 H217 m0 -3 v6" x={184} y={13} value={radius} />
        <Dimension path="M224 56 h6 m-3 0 V117 m-3 0 h6" x={262} y={86.5} value={height} />
        {'volume' in figure.params && <Label x={150} y={146}>{`体積 ${figure.params.volume} cm³`}</Label>}
      </>
    }
  }
}

export function GeometryFigure({ figure }: { figure: QuestionFigure }) {
  // The adjacent problem text conveys the same information to assistive technology.
  return <svg className="geometry-figure" viewBox="0 0 300 164" aria-hidden="true">
    <Shape figure={figure} />
  </svg>
}
