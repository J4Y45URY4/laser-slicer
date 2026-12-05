; LaserSlicer v0.4.0 - Ender 3 laser
; source: square.png (6x4 px)
; bed: 220.0 x 220.0 mm
; flavor: fan PWM (M106/M107)
; raster: floyd | pitch 0.15 mm | spacing 0.15 mm | 3000 mm/min | 60%
; cut: 2 passes @ 50% 500 mm/min | 1 contour / 4 points
; segments: 3 | contours: 1 | burn 43.0 mm | travel 34.6 mm
; estimated: 6s
; verify this file on scrap before running it on hardware
G21
G90
G94
M107
G28 X Y
G0 X10.000 Y10.000 F6000
M106 S153
G1 X13.000 Y10.000 F3000
M107
G0 X14.000 Y10.000 F6000
M106 S153
G1 X16.000 Y10.000 F3000
M107
G0 X16.000 Y10.150 F6000
M106 S153
G1 X10.000 Y10.150 F3000
; cut pass 1/2
M107
G0 X10.000 Y10.000 F6000
M106 S128
G1 X14.000 Y10.000 F500
G1 X14.000 Y14.000 F500
G1 X10.000 Y14.000 F500
G1 X10.000 Y10.000 F500
M107
; cut pass 2/2
M106 S128
G1 X14.000 Y10.000 F500
G1 X14.000 Y14.000 F500
G1 X10.000 Y14.000 F500
G1 X10.000 Y10.000 F500
M107
G0 X0.000 Y0.000 F6000
; end - 3 segments + 1 contour x 2 passes
