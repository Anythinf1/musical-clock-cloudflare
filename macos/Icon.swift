import AppKit
let output = CommandLine.arguments[1]
let size = 1024
let space = CGColorSpaceCreateDeviceRGB()
let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: size*4, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
context.setFillColor(NSColor.white.cgColor)
context.setStrokeColor(NSColor(white: 0.22, alpha: 1).cgColor)
context.setLineWidth(25)
context.addEllipse(in: CGRect(x: 38, y: 38, width: 948, height: 948)); context.drawPath(using: .fillStroke)
context.setLineCap(.round)
for i in 0..<60 {
 let angle = Double(i)*Double.pi/30
 let outer = 944.0/2-12
 let inner = outer-(i%5 == 0 ? 38:16)
 context.setLineWidth(i%5 == 0 ? 7:3)
 context.setStrokeColor(NSColor(white: i%5 == 0 ? 0.25:0.65, alpha: 1).cgColor)
 context.move(to: CGPoint(x: 512+sin(angle)*inner, y: 512+cos(angle)*inner))
 context.addLine(to: CGPoint(x: 512+sin(angle)*outer, y: 512+cos(angle)*outer)); context.strokePath()
}
func hand(_ angle: Double, _ length: Double, _ width: Double, _ color: NSColor) {
 context.setStrokeColor(color.cgColor); context.setLineWidth(width)
 context.move(to: CGPoint(x: 512-sin(angle)*50, y: 512-cos(angle)*50))
 context.addLine(to: CGPoint(x: 512+sin(angle)*length, y: 512+cos(angle)*length)); context.strokePath()
}
hand(-Double.pi/3,260,24,NSColor(white: 0.16, alpha: 1))
hand(Double.pi/3,360,16,NSColor(white: 0.16, alpha: 1))
let red=NSColor(red:0.78,green:0.29,blue:0.24,alpha:1)
hand(Double.pi*0.94,395,6,red)
context.setFillColor(red.cgColor);context.fillEllipse(in:CGRect(x:491,y:491,width:42,height:42))
let image=context.makeImage()!
let png=NSBitmapImageRep(cgImage:image).representation(using:.png,properties:[:])!
try png.write(to:URL(fileURLWithPath:output))
