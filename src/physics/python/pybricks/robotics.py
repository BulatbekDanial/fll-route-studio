# pybricks.robotics.DriveBase для симулятора: угол растёт по часовой (направо),
# дуга с radius > 0 — центр справа, отрицательный angle — назад.
import _hub
import _sched
from pybricks.parameters import Stop


class _Control:
    def limits(self, *args, **kwargs):
        return (1000, 2000, 100)

    def pid(self, *args, **kwargs):
        return (0, 0, 0, 0, 0)

    def target_tolerances(self, *args, **kwargs):
        return (5, 2)

    def stall_tolerances(self, *args, **kwargs):
        return (20, 200)


class DriveBase:
    def __init__(self, left_motor, right_motor, wheel_diameter, axle_track):
        self.left = left_motor
        self.right = right_motor
        _hub.db_new(left_motor.port, left_motor.dir, right_motor.port, right_motor.dir, wheel_diameter, axle_track)
        self.distance_control = _Control()
        self.heading_control = _Control()

    def straight(self, distance, then=Stop.HOLD, wait=True):
        return _sched.block(_hub.db_straight(distance, then), wait)

    def turn(self, angle, then=Stop.HOLD, wait=True):
        return _sched.block(_hub.db_turn(angle, then), wait)

    def curve(self, radius, angle, then=Stop.HOLD, wait=True):
        return _sched.block(_hub.db_curve(radius, angle, then), wait)

    def arc(self, radius, angle=None, distance=None, then=Stop.HOLD, wait=True):
        if angle is not None:
            op = _hub.db_curve(radius, angle, then)
        else:
            op = _hub.db_arc_distance(radius, distance or 0, then)
        return _sched.block(op, wait)

    def drive(self, speed, turn_rate):
        _hub.db_drive(speed, turn_rate)

    def stop(self):
        _hub.db_stop("coast")

    def brake(self):
        _hub.db_stop("brake")

    def distance(self):
        return int(_hub.db_distance())

    def angle(self):
        return int(_hub.db_angle())

    def state(self):
        s = _hub.db_state()
        return (int(s[0]), int(s[1]), int(s[2]), int(s[3]))

    def reset(self, distance=0, angle=0):
        _hub.db_reset(distance, angle)

    def settings(self, straight_speed=None, straight_acceleration=None, turn_rate=None, turn_acceleration=None):
        s = _hub.db_settings(straight_speed, straight_acceleration, turn_rate, turn_acceleration)
        if straight_speed is None and straight_acceleration is None and turn_rate is None and turn_acceleration is None:
            return (int(s[0]), int(s[1]), int(s[2]), int(s[3]))

    def done(self):
        return _hub.db_done()

    def stalled(self):
        return _hub.db_stalled()

    def use_gyro(self, use_gyro):
        _hub.db_use_gyro(use_gyro)


class GyroDriveBase(DriveBase):
    def __init__(self, *args):
        super().__init__(*args)
        self.use_gyro(True)
