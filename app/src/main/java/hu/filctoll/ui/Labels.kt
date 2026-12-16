package hu.filctoll.ui

import hu.filctoll.data.Attendance

fun attendanceLabel(attendance: Attendance): String = when (attendance) {
    Attendance.PRESENT -> "Jelen volt"
    Attendance.ABSENT -> "Hiányzott"
    Attendance.EXCUSED -> "Igazolt"
    Attendance.CANCELLED -> "Elmaradt"
}
