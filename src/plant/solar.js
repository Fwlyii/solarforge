import { panels } from './panels.js'
import { electrical } from './electrical.js'
import { terrain } from './terrain.js'
import { forest } from './forest.js'
export { HOME as initial, framing as fit } from './optics.js'

export function build(kit){
  terrain(kit)
  panels(kit)
  electrical(kit)
  forest(kit)
  return {}
}
