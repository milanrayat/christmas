// winwatch — tiny helper the Electron main process spawns on macOS.
//
// Prints one JSON line per change:
//   {"levels":{"desktopIcon":N}}                   once, at start
//   {"w":[[id,x,y,width,height], ...]}             front-to-back, normal windows only
//
// Only window bounds, ids and stacking order are read (never titles or pixels),
// so no Screen Recording permission is needed. Exits when its parent exits.
//
// Usage: winwatch <ownerPidToExclude> [intervalMs]

import CoreGraphics
import Foundation

setvbuf(stdout, nil, _IOLBF, 0)

let args = CommandLine.arguments
let excludePid = args.count > 1 ? Int(args[1]) ?? -1 : -1
let intervalMs = args.count > 2 ? max(16, Int(args[2]) ?? 50) : 50
let parent = getppid()

print("{\"levels\":{\"desktopIcon\":\(CGWindowLevelForKey(.desktopIconWindow)),\"desktop\":\(CGWindowLevelForKey(.desktopWindow))}}")

var last = ""
while true {
  if getppid() != parent { exit(0) }

  var rows: [String] = []
  if let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
    as? [[String: Any]]
  {
    for w in list {
      guard (w[kCGWindowLayer as String] as? Int) == 0 else { continue }
      if (w[kCGWindowOwnerPID as String] as? Int) == excludePid { continue }
      if let alpha = w[kCGWindowAlpha as String] as? Double, alpha < 0.05 { continue }
      guard let b = w[kCGWindowBounds as String] as? [String: Any],
        let x = (b["X"] as? NSNumber)?.intValue,
        let y = (b["Y"] as? NSNumber)?.intValue,
        let width = (b["Width"] as? NSNumber)?.intValue,
        let height = (b["Height"] as? NSNumber)?.intValue,
        let id = (w[kCGWindowNumber as String] as? NSNumber)?.intValue
      else { continue }
      // Normal windows cannot overlap the menu bar; y <= 0 means full-screen or
      // invisible system-owned windows, which never show the desktop anyway.
      if width < 80 || height < 40 || y <= 0 { continue }
      rows.append("[\(id),\(x),\(y),\(width),\(height)]")
    }
  }

  let line = "{\"w\":[\(rows.joined(separator: ","))]}"
  if line != last {
    print(line)
    last = line
  }
  usleep(useconds_t(intervalMs * 1000))
}
