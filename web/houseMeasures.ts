type Point = [number, number]

// SVG and the canvas share a 1000 × 800 viewport. Each dimension has its own
// outward normal so the label stays clear of both the slab and its neighbour.
export function houseMeasures(host: HTMLElement) {
  const box = host.parentElement!
  const axes = box.querySelectorAll<SVGGElement>('.measure')
  const leader = box.querySelector<SVGPathElement>('.pin path')!
  const anchor = box.querySelector<SVGGElement>('.pin g')!
  function dimension(group: SVGGElement, [x, y]: Point, [u, v]: Point) {
    const length = Math.hypot(u - x, v - y)
    const angle = Math.atan2(v - y, u - x) * 180 / Math.PI
    const center = length / 2
    group.setAttribute('transform', 'translate(' + x + ' ' + y + ') rotate(' + angle + ')')
    group.children[0].setAttribute('d',
      'M0 10V46 M' + length + ' 10V46 M-6 36H' + (center - 42) +
      ' M' + (center + 42) + ' 36H' + (length + 6))
    group.children[1].setAttribute('d', 'M-6 42l12 -12 M' + (length - 6) + ' 42l12 -12')
    group.children[2].setAttribute('x', String(center))
  }
  function place(sw: Point, se: Point, ne: Point, [x, y]: Point, opacity: number) {
    dimension(axes[0], sw, se)
    dimension(axes[1], se, ne)
    anchor.setAttribute('transform', 'translate(' + x + ' ' + y + ')')
    leader.setAttribute('d', 'M' + x + ' ' + y + 'V201L602 68H650')
    box.style.setProperty('--door-visibility', String(opacity))
    box.toggleAttribute('data-assembling', opacity < .5)
  }
  // The static WebP uses the final camera, with the slab occupying 94% of
  // the viewport. It is displayed at 94% scale to reserve room on the right.
  const poster = () => place([59,482],[727,687],[941,390],[470,350],1)
  return { place, poster }
}
