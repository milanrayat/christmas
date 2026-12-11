// Renders the BrickWinter app icon (1024px PNG): a snowy château under a
// big snowflake on a winter-night squircle. Run: swift scripts/make-icon.swift out.png
import AppKit

let S: CGFloat = 1024
let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "icon.png"
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(S), pixelsHigh: Int(S), bitsPerSample: 8,
                           samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                           bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
let g = NSGraphicsContext.current!.cgContext
// flip to top-left origin
g.translateBy(x: 0, y: S); g.scaleBy(x: 1, y: -1)

func rgb(_ hex: UInt32, _ a: CGFloat = 1) -> CGColor {
  CGColor(red: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: a)
}

// squircle body (Apple grid: 824 box with ~185 radius, centred)
let inset: CGFloat = 100
let body = CGRect(x: inset, y: inset, width: S - 2 * inset, height: S - 2 * inset)
let path = CGPath(roundedRect: body, cornerWidth: 185, cornerHeight: 185, transform: nil)
g.saveGState()
g.setShadow(offset: CGSize(width: 0, height: -12), blur: 28, color: rgb(0x000000, 0.35))
g.addPath(path); g.setFillColor(rgb(0x16264a)); g.fillPath()
g.restoreGState()
g.saveGState()
g.addPath(path); g.clip()
let sky = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
                     colors: [rgb(0x0c1532), rgb(0x22355f), rgb(0x4a5f8c)] as CFArray, locations: [0, 0.6, 1])!
g.drawLinearGradient(sky, start: CGPoint(x: 0, y: inset), end: CGPoint(x: 0, y: S - inset), options: [])

// stars
srand48(7)
for _ in 0..<60 {
  let x = inset + CGFloat(drand48()) * body.width
  let y = inset + CGFloat(drand48() * drand48()) * body.height * 0.6
  let r = 1.5 + CGFloat(drand48()) * 3
  g.setFillColor(rgb(0xffffff, 0.3 + CGFloat(drand48()) * 0.6))
  g.fillEllipse(in: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r))
}

// snowflake glow
let c = CGPoint(x: S / 2, y: 345)
let glow = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
                      colors: [rgb(0xdfe8ff, 0.45), rgb(0xdfe8ff, 0)] as CFArray, locations: [0, 1])!
g.drawRadialGradient(glow, startCenter: c, startRadius: 0, endCenter: c, endRadius: 300, options: [])

// snowflake
g.setStrokeColor(rgb(0xffffff)); g.setLineCap(.round)
let R: CGFloat = 175
for i in 0..<6 {
  let a = CGFloat(i) * .pi / 3 - .pi / 2
  let dx = cos(a), dy = sin(a)
  g.setLineWidth(30)
  g.move(to: c); g.addLine(to: CGPoint(x: c.x + dx * R, y: c.y + dy * R)); g.strokePath()
  g.setLineWidth(22)
  for (t, l) in [(0.5 as CGFloat, 70 as CGFloat), (0.78, 46)] {
    let p = CGPoint(x: c.x + dx * R * t, y: c.y + dy * R * t)
    for s in [-1.0, 1.0] as [CGFloat] {
      let b = a + s * .pi / 4
      g.move(to: p); g.addLine(to: CGPoint(x: p.x + cos(b) * l, y: p.y + sin(b) * l)); g.strokePath()
    }
  }
}
g.setFillColor(rgb(0xffffff))
g.fillEllipse(in: CGRect(x: c.x - 28, y: c.y - 28, width: 56, height: 56))

// snowy ground
let ground = CGMutablePath()
ground.move(to: CGPoint(x: 0, y: S))
ground.addLine(to: CGPoint(x: 0, y: 760))
ground.addQuadCurve(to: CGPoint(x: S, y: 750), control: CGPoint(x: S / 2, y: 720))
ground.addLine(to: CGPoint(x: S, y: S)); ground.closeSubpath()

// château silhouette
func rect(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ col: CGColor) {
  g.setFillColor(col); g.fill(CGRect(x: x, y: y, width: w, height: h))
}
func roof(_ x: CGFloat, _ base: CGFloat, _ w: CGFloat, _ h: CGFloat, _ inset: CGFloat) {
  g.setFillColor(rgb(0x1c2640))
  g.move(to: CGPoint(x: x - 4, y: base)); g.addLine(to: CGPoint(x: x + inset, y: base - h))
  g.addLine(to: CGPoint(x: x + w - inset, y: base - h)); g.addLine(to: CGPoint(x: x + w + 4, y: base)); g.fillPath()
  g.setFillColor(rgb(0xeef3fb))
  g.fill(CGRect(x: x + inset - 4, y: base - h - 6, width: w - 2 * inset + 8, height: 12))
  g.fill(CGRect(x: x - 6, y: base - 5, width: w + 12, height: 9))
}
let wall = rgb(0x3b4a6e)
let baseY: CGFloat = 752
rect(250, 660, 524, 92, wall); roof(250, 660, 524, 46, 20)
rect(200, 640, 110, 112, wall); roof(200, 640, 110, 70, 18)
rect(714, 640, 110, 112, wall); roof(714, 640, 110, 70, 18)
rect(437, 615, 150, 137, wall); roof(437, 615, 150, 92, 22)
for (x, y) in [(272, 690), (322, 690), (372, 690), (612, 690), (662, 690), (712, 690), (228, 670), (770, 670),
               (460, 650), (500, 650), (540, 650)] as [(CGFloat, CGFloat)] {
  g.setFillColor(rgb(0xffcf7d)); g.fill(CGRect(x: x, y: y, width: 22, height: 36))
}
g.setFillColor(rgb(0xffd690)); g.fill(CGRect(x: 497, y: 712, width: 30, height: 40))

let snow = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
                      colors: [rgb(0xc5d2e8), rgb(0xf3f6fb)] as CFArray, locations: [0, 1])!
g.addPath(ground); g.clip()
g.drawLinearGradient(snow, start: CGPoint(x: 0, y: 730), end: CGPoint(x: 0, y: S - inset), options: [])
g.restoreGState()

NSGraphicsContext.restoreGraphicsState()
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out))
