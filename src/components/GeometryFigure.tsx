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

function Box({ figure }: { figure: Extract<QuestionFigure, { kind: 'cuboid' | 'cube' }> }) {
  if (figure.kind === 'cube') {
    return <>
      <path d="M92 51 H176 L208 25 H124 Z M92 51 V135 H176 L208 109 V25 M176 51 V135" />
      <Label x={134} y={150}>{cm(figure.params.side)}</Label>
    </>
  }

  const { params } = figure
  return <>
    <path d="M65 57 H183 L229 27 H111 Z M65 57 V129 H183 L229 99 V27 M183 57 V129" />
    {params.height === null ? <>
      <Label x={147} y={42}>{`底面積 ${params.baseArea} cm²`}</Label>
      <Label x={37} y={93}>{cm(params.height)}</Label>
      <Label x={145} y={149}>{`体積 ${params.volume} cm³`}</Label>
    </> : <>
      <Label x={124} y={146}>{cm(params.width)}</Label>
      <Label x={36} y={93}>{cm(params.height)}</Label>
      <Label x={244} y={44}>{cm(params.length)}</Label>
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
          <Altitude x={119} top={37} bottom={89} value={height} />
          <Label x={155} y={22}>{cm(top)}</Label>
          <Label x={155} y={103}>{cm(bottom)}</Label>
          <Label x={261} y={111}>{cm(prismHeight)}</Label>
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
      </>
    case 'cuboid':
    case 'cube':
      return <Box figure={figure} />
    case 'triangularPrism': {
      const { base, height, prismHeight } = figure.params
      return <>
        <path d="M73 90 L148 24 L223 90 Z M73 90 V134 H223 V90" />
        <path className="geometry-figure-dotted" d="M148 90 V68 M73 134 L148 68 L223 134" />
        <Altitude x={148} top={24} bottom={90} value={height} />
        <Label x={148} y={104}>{cm(base)}</Label>
        <Label x={252} y={112}>{cm(prismHeight)}</Label>
      </>
    }
    case 'cylinder': {
      const { radius, height } = figure.params
      return <>
        <path d="M83 44 V117 A67 17 0 0 0 217 117 V44" />
        <path className="geometry-figure-dotted" d="M83 117 A67 17 0 0 1 217 117" />
        <ellipse cx="150" cy="44" rx="67" ry="17" />
        <path d="M150 44 H217" />
        <circle className="geometry-figure-center" cx="150" cy="44" r="2.5" />
        <Label x={180} y={17}>{cm(radius)}</Label>
        <Altitude x={150} top={49} bottom={117} value={height} />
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
