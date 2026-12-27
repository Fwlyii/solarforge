// All lengths are model units. The view is orthographic so parallel rows stay
// legible and labels can be projected directly onto the front of the canvas.
export const HOME = Object.freeze({yaw: .697, pitch: .304, zoom: 1, x: 0, y: 0})
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value))

export function framing(width, height, yaw, pitch) {
  const x = Math.abs(Math.cos(yaw)), z = Math.abs(Math.sin(yaw))
  const s = Math.sin(pitch), c = Math.cos(pitch)
  const halfWidth = 43*x + 29*z + 7
  const halfDepth = 43*z + 29*x + 7
  const bottom = halfDepth*s + 7.2*c
  // Include the high points of both transmission towers at low angles.
  const top = Math.max(halfDepth*s + 4.8*c,
    ...[[24.5,-25.4],[40.3,-16.4]].map(([px,pz]) =>
      19*c - s*(Math.sin(yaw)*px+Math.cos(yaw)*pz)))
  const small = width < 580
  const paddingTop = Math.min(height*.175,small ? 46 : 76)
  const paddingBottom = small ? 28 : 5
  const scale = Math.min(width*.985/(halfWidth*2),
    (height-paddingTop-paddingBottom)/(top+bottom))
  const center = (paddingTop-paddingBottom)/2 + (top-bottom)*scale/2
  return {scale,center}
}

// Scale about the cursor in the image plane, including when a zoom limit is hit.
export function zoomAt(view,factor,x,y) {
  const zoom = clamp(view.zoom*factor,.72,4.4), ratio = zoom/view.zoom
  return {...view,zoom,x:x-(x-view.x)*ratio,y:y-(y-view.y)*ratio}
}

export function panelRows(count) {
  if (!Number.isInteger(count)||count<1) return []
  const rows = Math.max(1,Math.round(9/count))
  const bank = 46/count, pitch = (bank-.65)/rows
  return Array.from({length:count},(_,group)=>Array.from({length:rows},(_,i)=>({
    x: -41 + bank*group + .325 + pitch*(i+.5), width: Math.min(pitch*.627,4.95)
  })))
}
