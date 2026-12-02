import math
_SEGS = []
_FILLS = []
_OUT = [True]
_BG = ['white']

def _emit(x1, y1, x2, y2, col, w):
    _SEGS.append((x1, y1, x2, y2, col, w))
    if _OUT[0]:
        print('\x00%d %d %d %d' % (int(round(x1)), int(round(y1)), int(round(x2)), int(round(y2))))

def _col(a):
    if len(a) == 1:
        a = a[0]
    if isinstance(a, (tuple, list)):
        if len(a) == 3:
            r, g, b = a
            if r <= 1 and g <= 1 and b <= 1 and (isinstance(r, float) or isinstance(g, float) or isinstance(b, float)):
                r, g, b = int(r * 255), int(g * 255), int(b * 255)
            return '#%02x%02x%02x' % (int(r), int(g), int(b))
    return str(a)

class Turtle:
    def __init__(self, *a, **k):
        self._x = 0.0
        self._y = 0.0
        self._h = 0.0
        self._down = True
        self._pc = 'black'
        self._fc = 'black'
        self._w = 1
        self._poly = None
        self._vis = True

    def forward(self, d):
        r = math.radians(self._h)
        self._move(self._x + d * math.cos(r), self._y + d * math.sin(r))
    fd = forward

    def backward(self, d):
        self.forward(-d)
    bk = backward
    back = backward

    def _move(self, x, y):
        if self._down:
            _emit(self._x, self._y, x, y, self._pc, self._w)
        self._x = x
        self._y = y
        if self._poly is not None:
            self._poly.append((x, y))

    def right(self, a):
        self._h = (self._h - a) % 360
    rt = right

    def left(self, a):
        self._h = (self._h + a) % 360
    lt = left

    def goto(self, x, y=None):
        if y is None:
            x, y = x
        self._move(float(x), float(y))
    setpos = goto
    setposition = goto

    def setx(self, x):
        self._move(float(x), self._y)

    def sety(self, y):
        self._move(self._x, float(y))

    def setheading(self, a):
        self._h = a % 360
    seth = setheading

    def home(self):
        self._move(0.0, 0.0)
        self._h = 0.0

    def circle(self, radius, extent=None, steps=None):
        if extent is None:
            extent = 360
        frac = abs(extent) / 360.0
        if steps is None:
            steps = 1 + int(min(11 + abs(radius) / 6.0, 59.0) * frac)
        w = 1.0 * extent / steps
        w2 = 0.5 * w
        l = 2.0 * radius * math.sin(math.radians(w2))
        if radius < 0:
            l, w, w2 = -l, -w, -w2
        self.left(w2)
        for i in range(steps):
            self.forward(l)
            self.left(w)
        self.left(-w2)

    def penup(self):
        self._down = False
    pu = penup
    up = penup

    def pendown(self):
        self._down = True
    pd = pendown
    down = pendown

    def isdown(self):
        return self._down

    def pensize(self, w=None):
        if w is None:
            return self._w
        self._w = w
    width = pensize

    def pencolor(self, *a):
        if a:
            self._pc = _col(a)
        return self._pc

    def fillcolor(self, *a):
        if a:
            self._fc = _col(a)
        return self._fc

    def color(self, *a):
        if len(a) == 2 and not isinstance(a[0], (int, float)):
            self._pc = _col((a[0],))
            self._fc = _col((a[1],))
        elif a:
            self._pc = self._fc = _col(a)

    def begin_fill(self):
        self._poly = [(self._x, self._y)]

    def end_fill(self):
        if self._poly is not None and len(self._poly) > 2:
            _FILLS.append((list(self._poly), self._fc))
        self._poly = None

    def dot(self, size=None, *col):
        pass

    def position(self):
        return (self._x, self._y)
    pos = position

    def xcor(self):
        return self._x

    def ycor(self):
        return self._y

    def heading(self):
        return self._h

    def speed(self, *a):
        pass

    def shape(self, *a):
        pass

    def shapesize(self, *a, **k):
        pass

    def hideturtle(self):
        self._vis = False
    ht = hideturtle

    def showturtle(self):
        self._vis = True
    st = showturtle

    def write(self, *a, **k):
        pass

    def stamp(self):
        pass

    def clear(self):
        pass

    def reset(self):
        self.__init__()

Pen = Turtle
RawTurtle = Turtle

class _Screen:
    def bgcolor(self, *a):
        if a:
            _BG[0] = _col(a)
    def title(self, *a): pass
    def setup(self, *a, **k): pass
    def screensize(self, *a, **k): pass
    def tracer(self, *a, **k): pass
    def update(self): pass
    def exitonclick(self): pass
    def mainloop(self): pass
    def done(self): pass
    def onclick(self, *a, **k): pass
    def onkey(self, *a, **k): pass
    def listen(self): pass

_screen = _Screen()

def Screen():
    return _screen

_t = Turtle()

def forward(d): _t.forward(d)
def fd(d): _t.forward(d)
def backward(d): _t.backward(d)
def bk(d): _t.backward(d)
def back(d): _t.backward(d)
def right(a): _t.right(a)
def rt(a): _t.right(a)
def left(a): _t.left(a)
def lt(a): _t.left(a)
def goto(x, y=None): _t.goto(x, y)
def setpos(x, y=None): _t.goto(x, y)
def setposition(x, y=None): _t.goto(x, y)
def setx(x): _t.setx(x)
def sety(y): _t.sety(y)
def setheading(a): _t.setheading(a)
def seth(a): _t.setheading(a)
def home(): _t.home()
def circle(r, extent=None, steps=None): _t.circle(r, extent, steps)
def penup(): _t.penup()
def pu(): _t.penup()
def up(): _t.penup()
def pendown(): _t.pendown()
def pd(): _t.pendown()
def down(): _t.pendown()
def isdown(): return _t.isdown()
def pensize(w=None): return _t.pensize(w)
def width(w=None): return _t.pensize(w)
def pencolor(*a): return _t.pencolor(*a)
def fillcolor(*a): return _t.fillcolor(*a)
def color(*a): _t.color(*a)
def begin_fill(): _t.begin_fill()
def end_fill(): _t.end_fill()
def dot(*a): pass
def position(): return _t.position()
def pos(): return _t.position()
def xcor(): return _t.xcor()
def ycor(): return _t.ycor()
def heading(): return _t.heading()
def speed(*a): pass
def shape(*a): pass
def shapesize(*a, **k): pass
def hideturtle(): pass
def ht(): pass
def showturtle(): pass
def st(): pass
def write(*a, **k): pass
def stamp(): pass
def clear(): pass
def bgcolor(*a): _screen.bgcolor(*a)
def title(*a): pass
def setup(*a, **k): pass
def tracer(*a, **k): pass
def update(): pass
def done(): pass
def mainloop(): pass
def exitonclick(): pass
