#!/usr/bin/env python3
"""The nine chef characters (27 Dec 2026). One kitchen thing per chef type, all with Pronto's face,
hat and soft clay look, and one signature move each. Writes tavola-app/src/lib/chef-svg.ts.
Usage: python3 tools/chefs/build.py [folder for the plain .svg files]"""
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
INK = "#2A1A14"

def defs(extra=""):
    def clay(i, s, dx, dy, d, h):
        return f'''<filter id="{i}" filterUnits="userSpaceOnUse" x="-60" y="-80" width="340" height="400" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="{s}" result="b"/>
<feOffset in="b" dx="{-dx}" dy="{-dy}" result="a"/><feComposite in="SourceAlpha" in2="a" operator="out" result="x"/><feFlood flood-color="#4A2413" flood-opacity="{d}"/><feComposite in2="x" operator="in" result="sh"/>
<feOffset in="b" dx="{dx*.8}" dy="{dy*.8}" result="c"/><feComposite in="SourceAlpha" in2="c" operator="out" result="y"/><feFlood flood-color="#FFF" flood-opacity="{h}"/><feComposite in2="y" operator="in" result="hi"/>
<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="sh"/><feMergeNode in="hi"/></feMerge></filter>'''
    return "<defs>" + clay("c", 5, 5, 7, .42, .62) + clay("k", 2.2, 2.2, 3, .4, .6) + \
        '<filter id="soft" filterUnits="userSpaceOnUse" x="-60" y="-80" width="340" height="400"><feGaussianBlur stdDeviation="3"/></filter>' + extra + "</defs>"

# Pronto's face: round glossy eyes, small brows, open smile, pink cheeks.
def eye(x, y, s=1.0, cls="eye"):
    return f'<g class="{cls}" style="transform-origin:{x}px {y}px"><circle cx="{x}" cy="{y}" r="{8.4*s}" fill="{INK}"/><circle cx="{x+2.6*s}" cy="{y-3*s}" r="{2.9*s}" fill="#fff"/><circle cx="{x-2.6*s}" cy="{y+3.2*s}" r="{1.4*s}" fill="#fff" opacity=".6"/></g>'
def brows(x, y, gap, s=1.0, up=0):
    return f'<path d="M{x-gap-5*s} {y-14*s}q{5*s} {-5*s} {10*s} {-2*s}M{x+gap-5*s} {y-16*s-up}q{5*s} {-3*s} {10*s} {2*s}" stroke="{INK}" stroke-width="{2.8*s}" stroke-linecap="round" fill="none"/>'
def cheeks(x, y, gap, s=1.0):
    return f'<ellipse cx="{x-gap-7*s}" cy="{y+12*s}" rx="{8*s}" ry="{5*s}" fill="#FF7F66" opacity=".62" filter="url(#soft)"/><ellipse cx="{x+gap+7*s}" cy="{y+12*s}" rx="{8*s}" ry="{5*s}" fill="#FF7F66" opacity=".62" filter="url(#soft)"/>'
def smile(x, y, s=1.0):
    return f'<path d="M{x-11*s} {y+8*s}q{11*s} {4*s} {22*s} 0q{-2*s} {13*s} {-11*s} {13*s}t{-11*s} {-13*s}z" fill="#5A1E16"/><path d="M{x-6*s} {y+17*s}q{6*s} {-5*s} {12*s} 0q{-3*s} {4*s} {-6*s} {4*s}t{-6*s} {-4*s}z" fill="#F4735E"/>'
def calm(x, y, s=1.0): return f'<path d="M{x-10*s} {y+9*s}q{10*s} {11*s} {20*s} 0" stroke="#5A1E16" stroke-width="{4*s}" stroke-linecap="round" fill="none"/>'
def ooh(x, y, s=1.0): return f'<ellipse cx="{x}" cy="{y+14*s}" rx="{5.6*s}" ry="{7*s}" fill="#5A1E16"/><ellipse cx="{x}" cy="{y+17.5*s}" rx="{3.4*s}" ry="{2.6*s}" fill="#F4735E"/>'
def face(x, y, gap=17, s=1.0, mouth=smile):
    return cheeks(x, y, gap, s) + eye(x-gap, y, s) + eye(x+gap, y, s) + brows(x, y, gap, s) + mouth(x, y, s)

def hat(x, y, s=1.0, r=0, cls="hat"):
    """Pronto's puffy hat; x, y is the middle of its lower edge."""
    p = f'<path d="M{x-23*s} {y-20*s}c{-20*s} {-3*s} {-19*s} {-30*s} {3*s} {-28*s}c{4*s} {-16*s} {34*s} {-18*s} {39*s} {-2*s}c{22*s} {-4*s} {25*s} {24*s} {4*s} {30*s}z" fill="#FFF6E6"/>'
    b = f'<path d="M{x-24*s} {y-24*s}q{24*s} {7*s} {48*s} 0l{-2*s} {22*s}q{-22*s} {7*s} {-44*s} 0z" fill="#FBEBD3"/>'
    f = f'<path d="M{x-10*s} {y-27*s}q{-3*s} {-9*s} {-1*s} {-15*s}M{x+9*s} {y-27*s}q{4*s} {-9*s} {1*s} {-16*s}" stroke="#DCC4A2" stroke-width="{2*s}" fill="none" stroke-linecap="round"/>'
    return f'<g class="{cls}" style="transform-origin:{x}px {y}px"><g transform="rotate({r} {x} {y})"><g filter="url(#k)">{p}</g><g filter="url(#k)">{b}</g>{f}</g></g>'

def limb(d, col, w=13): return f'<path d="{d}" stroke="{col}" stroke-width="{w}" stroke-linecap="round" fill="none" filter="url(#k)"/>'
def hand(x, y, col, r=9.5): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{col}" filter="url(#k)"/>'
def foot(x, y, col, w=17, cls=""): return f'<g class="{cls}"><ellipse cx="{x}" cy="{y}" rx="{w}" ry="9.5" fill="{col}" filter="url(#k)"/></g>'
def shoe(x, y, col, cls="", r=0):
    return f'<g class="{cls}" style="transform-origin:{x}px {y-22}px"><g transform="rotate({r} {x} {y})"><path d="M{x-13} {y-14}q9 -4 14 3q5 6 15 7q6 2 5 9q-1 3 -5 3h-28q-5 0 -5 -5z" fill="{col}" filter="url(#k)"/><path d="M{x-14} {y+6}h33" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/><path d="M{x-1} {y-8}l5 -4M{x+4} {y-4}l5 -4" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></g></g>'
def shadow(rx=58, cx=110): return f'<ellipse class="sh" style="transform-origin:{cx}px 230px" cx="{cx}" cy="230" rx="{rx}" ry="6.5" fill="#0B2A1B" opacity=".2"/>'
def puff(x, y, r, cls, st=""): return f'<g class="{cls}" style="transform-origin:{x}px {y}px;{st}"><circle cx="{x}" cy="{y}" r="{r}" fill="#fff" opacity=".9"/><circle cx="{x+r*.8}" cy="{y+r*.25}" r="{r*.7}" fill="#fff" opacity=".9"/><circle cx="{x-r*.8}" cy="{y+r*.3}" r="{r*.65}" fill="#fff" opacity=".9"/></g>'

BASE = """.eye{animation:bl 3.4s 2 1s both}@keyframes bl{0%,92%,100%{transform:scaleY(1)}96%{transform:scaleY(.08)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}"""
def later(css, w):
    """The move starts w seconds later, when the character has come in (chefEntrance in chef-art.ts)."""
    def one(m):
        t = re.findall(r"(?<![\w.-])(-?[\d.]+)s\b", m[1])
        if len(t) > 1: i = m[1].index(t[1] + "s", m[1].index(t[0] + "s") + len(t[0]) + 1); return "animation:" + m[1][:i] + f"{float(t[1])+w:g}s" + m[1][i+len(t[1])+1:]
        return "animation:" + m[1].replace(t[0] + "s", f"{t[0]}s {w:g}s", 1)
    css = re.sub(r"animation:([^;}]+)", one, css)
    return re.sub(r"animation-delay:([\d.]+)s", lambda m: f"animation-delay:{float(m[1])+w:g}s", css)
def svg(label, css, body, extra="", size=1.0, wait=0):
    if wait: css = later(css, wait); body = re.sub(r"animation-delay:([\d.]+)s", lambda m: f"animation-delay:{float(m[1])+wait:g}s", body)
    # size < 1: room inside the picture for a big move
    if size != 1: body = f'<g transform="translate({110*(1-size):.2f} {230*(1-size):.2f}) scale({size})">{body}</g>'
    s = f'<svg xmlns="http://www.w3.org/2000/svg" width="220" height="240" viewBox="0 0 220 240" role="img" aria-label="{label}"><style>{css}{BASE}</style>{defs(extra)}{body}</svg>'
    return re.sub(r"(\d+\.\d\d)\d+", r"\1", re.sub(r">\s+<", "><", re.sub(r"\n\s*", "", s)))

A = {}

# ---- Classic Sprinter: a retro toaster. The same good thing, in no time: the toast pops and lifts the hat.
C = "#EF6A55"
A["classic_sprinter"] = svg("A little red toaster in running shoes, its toast popping up under the chef hat",
 """.l{animation:run .2s 6 alternate ease-in-out both}.r{animation:run .2s 6 alternate-reverse ease-in-out both}@keyframes run{from{transform:rotate(24deg)}to{transform:rotate(-22deg)}}
.b{animation:hop .2s 6 alternate ease-out both}@keyframes hop{to{transform:translateY(-6px)}}
.t{animation:pop 1.25s 3 1.3s cubic-bezier(.3,1.5,.5,1) both}@keyframes pop{0%,12%{transform:translateY(16px)}30%{transform:translateY(-16px)}44%{transform:translateY(-10px)}78%{transform:translateY(-10px)}100%{transform:translateY(0)}}
.hat{animation:lift 1.25s 3 1.3s both}@keyframes lift{0%,12%{transform:translateY(14px)}32%{transform:translateY(-30px) rotate(-9deg)}50%{transform:translateY(-10px) rotate(3deg)}78%{transform:translateY(-10px)}100%{transform:translateY(0)}}
.lv{animation:lev 1.25s 3 1.3s both}@keyframes lev{0%,12%{transform:translateY(20px)}24%,100%{transform:none}}
.sp{animation:sp .2s 6 alternate both}@keyframes sp{from{opacity:1}to{opacity:.25;transform:translateX(-8px)}}""",
 shadow() + '<g class="sp" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"><path d="M8 128h22M2 150h24M12 172h18"/></g>'
 + '<g class="l" style="transform-origin:88px 200px">' + limb("M88 200v14", C) + shoe(88, 221, "#2F6FB5") + '</g><g class="r" style="transform-origin:132px 200px">' + limb("M132 200v14", C) + shoe(132, 221, "#2F6FB5") + '</g>'
 + '<g class="b">' + limb("M56 160q-20 4 -22 20", C) + hand(34, 181, C)
 + '<path d="M60 104q0 -12 12 -12h76q12 0 12 12z" fill="#5A1A12"/>'
 + '<g class="t"><g filter="url(#k)"><path d="M74 118v-32q-9 -4 -7 -14q3 -9 16 -8h26q13 -1 16 8q2 10 -7 14v32z" fill="#E9B26B"/></g><path d="M80 116v-31q-7 -4 -5 -10q2 -5 11 -5h21q9 0 11 5q2 6 -5 10v31z" fill="#FBE3B4"/></g>'
 + hat(97, 70, .92, -6)
 + f'<path d="M46 128q0 -24 20 -26q44 6 88 0q20 2 20 26v50q0 25 -25 25h-78q-25 0 -25 -25z" fill="{C}" filter="url(#c)"/>'
 + ''
 + '<path d="M52 186h116" stroke="#FFD9CC" stroke-width="5" stroke-linecap="round" opacity=".9"/>'
 + '<g class="lv"><rect x="170" y="128" width="17" height="11" rx="5.5" fill="#7A2A20" filter="url(#k)"/></g>'
 + limb("M168 160q20 -2 24 -20", C) + hand(193, 138, C) + face(110, 142, 20, 1.12) + '</g>', size=.92)

# ---- Classic All-rounder: a frying pan flipping a pancake, golden every time.
C = "#F2B632"
A["classic_allrounder"] = svg("A round yellow frying pan in an apron, flipping a pancake",
 """.bd{animation:sw 1.5s 3 .3s ease-in-out both}@keyframes sw{0%,100%{transform:none}30%{transform:translateY(4px) scaleY(.97)}50%{transform:translateY(-5px)}}
.ar{animation:ar 1.5s 3 .3s ease-in-out both}@keyframes ar{0%,100%{transform:rotate(0)}28%{transform:rotate(16deg)}44%{transform:rotate(-20deg)}70%{transform:rotate(-4deg)}}
.pk{animation:pk 1.5s 3 .3s both}@keyframes pk{0%{transform:none}28%{transform:translateY(10px)}58%{transform:translateY(-46px) rotate(200deg);animation-timing-function:ease-in}90%{transform:translateY(5px) rotate(360deg)}100%{transform:rotate(360deg)}}""",
 shadow(50, 104) + foot(84, 222, C) + foot(124, 222, C) + '<g class="bd" style="transform-origin:104px 222px">'
 + '<g transform="rotate(-54 104 148)"><path d="M95 96h18l2 -56q-1 -9 -11 -9t-11 9z" fill="#7A4A2C" filter="url(#k)"/><circle cx="104" cy="43" r="3.8" fill="#4C2A17"/><path d="M93 74h22v20h-22z" fill="#D99A20"/></g>'
 + limb("M46 158q-18 8 -14 26", C) + hand(33, 186, C)
 + f'<circle cx="104" cy="148" r="66" fill="{C}" filter="url(#c)"/><circle cx="104" cy="147" r="54" fill="#FFF1D2"/><circle cx="104" cy="147" r="54" fill="none" stroke="#D9962010" stroke-width="3"/><path d="M58 128a50 50 0 0 1 60 -29" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".9"/>'
 + '<path d="M64 176q40 10 80 0q-6 22 -22 26h-36q-16 -4 -22 -26z" fill="#fff" filter="url(#k)"/><path d="M92 186h24v7q-12 7 -24 0z" fill="#E6EFE9"/>'
 + hat(114, 89, .98, 8) + face(104, 138, 19, 1.12) + '</g>'
 + '<g class="ar" style="transform-origin:160px 168px">' + limb("M160 168q18 -2 24 -22", C) + '<path d="M184 150l2 -28" stroke="#7A4A2C" stroke-width="6" stroke-linecap="round"/><path d="M166 116h38q3 0 2 4l-3 6h-36l-3 -6q-1 -4 2 -4z" fill="#C9D3D0" filter="url(#k)"/>' + hand(184, 148, C) + '</g>'
 + '<g class="pk" style="transform-origin:185px 107px"><ellipse cx="185" cy="109" rx="24" ry="8" fill="#D98A3A" filter="url(#k)"/><ellipse cx="185" cy="105.5" rx="21" ry="5.5" fill="#F3BE73"/><rect x="180" y="99" width="11" height="6.5" rx="2.2" fill="#FFF1A8" filter="url(#k)"/></g>', wait=1.5)

# ---- Classic Simmerer: a cast-iron pot that has all evening. The lid breathes, slippers on.
C = "#3F7DB8"
A["classic_simmerer"] = svg("A blue cast-iron pot in slippers, humming while its lid lets the steam out",
 """.bd{animation:sway 3s 2 ease-in-out both}@keyframes sway{0%,100%{transform:rotate(0)}25%{transform:rotate(-2.4deg)}75%{transform:rotate(2.4deg)}}
.ld{animation:ld 1.5s 4 ease-in-out both}@keyframes ld{0%,100%{transform:none}40%{transform:translateY(-9px) rotate(-3deg)}60%{transform:translateY(-7px) rotate(3deg)}}
.s1,.s2,.s3{animation:st 3s 2 ease-out both}.s2{animation-delay:.7s}.s3{animation-delay:1.4s}@keyframes st{0%{opacity:0;transform:translateY(12px) scale(.4)}30%{opacity:.95}100%{opacity:0;transform:translateY(-34px) scale(1.25)}}
.s4{animation:hold 1s 5s ease-out both}@keyframes hold{from{opacity:0;transform:translateY(12px) scale(.4)}}
.sp{animation:stir 1.5s 4 ease-in-out both}@keyframes stir{50%{transform:rotate(-9deg)}}""",
 shadow(66) + foot(82, 222, "#E9836B", 20) + foot(138, 222, "#E9836B", 20) + '<g fill="#fff" opacity=".95"><circle cx="72" cy="216" r="5"/><circle cx="148" cy="216" r="5"/></g>'
 + '<g class="bd" style="transform-origin:110px 222px">' + puff(46, 92, 8, "s1", "opacity:.0") + puff(176, 88, 9, "s2") + puff(158, 62, 7, "s3", "opacity:0") + puff(172, 72, 8, "s4") + puff(188, 52, 5.5, "s4")
 + f'<rect x="20" y="134" width="30" height="17" rx="8.5" fill="{C}" filter="url(#k)"/><rect x="170" y="134" width="30" height="17" rx="8.5" fill="{C}" filter="url(#k)"/>'
 + '<path d="M42 104h136v20h-136z" fill="#173A5C"/>' + f'<path d="M36 118h148v50q0 46 -46 46h-56q-46 0 -46 -46z" fill="{C}" filter="url(#c)"/>'
 + '<g class="ld" style="transform-origin:110px 116px">' + f'<path d="M34 116q6 -32 76 -32t76 32q0 7 -7 7h-138q-7 0 -7 -7z" fill="#5794CC" filter="url(#c)"/>' + '<ellipse cx="110" cy="84" rx="13" ry="6" fill="#EBD9B8" filter="url(#k)"/>' + hat(110, 82, 1.0, 5) + '</g>'
 + face(110, 150, 21, 1.15, calm)
 + '<path d="M60 190q50 12 100 0" stroke="#fff" stroke-width="3" fill="none" opacity=".35" stroke-linecap="round"/>'
 + limb("M44 172q-14 14 -4 30", C) + hand(41, 204, C)
 + '<g class="sp" style="transform-origin:178px 196px"><path d="M180 202l10 -56" stroke="#B9783F" stroke-width="7" stroke-linecap="round" filter="url(#k)"/><ellipse cx="192" cy="134" rx="10" ry="15" transform="rotate(10 192 134)" fill="#CE9152" filter="url(#k)"/></g>'
 + limb("M174 172q14 8 7 24", C) + hand(181, 196, C) + '</g>', wait=2.4)

# ---- Curious Sprinter: a whistling kettle with a magnifying glass, darting to the next thing.
C = "#8F78D0"
A["curious_sprinter"] = svg("A purple kettle dashing about with a magnifying glass, one eye huge behind it",
 """.bd{animation:peek 3.6s .2s cubic-bezier(.5,0,.2,1) both}@keyframes peek{0%{transform:none}14%{transform:translateX(-15px) rotate(-7deg)}34%{transform:translateX(-15px) rotate(-7deg)}46%{transform:translateX(13px) rotate(6deg)}68%{transform:translateX(13px) rotate(6deg)}80%{transform:translateY(-14px)}90%,100%{transform:none}}
.mg{animation:mg 3.6s .2s ease-in-out both}@keyframes mg{0%,100%{transform:none}20%{transform:translate(-5px,3px)}55%{transform:translate(4px,-4px)}80%{transform:translate(0,-6px) rotate(-6deg)}}
.w1,.w2,.w3{animation:wh 1.2s 4 ease-out both}.w2{animation-delay:.3s}.w3{animation-delay:.6s}@keyframes wh{0%{opacity:0;transform:scale(.3)}35%{opacity:1}100%{opacity:0;transform:translate(4px,-22px) scale(1.25)}}
.l{animation:tp .2s 18 alternate both}.r{animation:tp .2s 18 alternate-reverse both}@keyframes tp{to{transform:translateY(-6px)}}
.sp{animation:sp .2s 18 alternate both}@keyframes sp{from{opacity:1}to{opacity:.3;transform:translateX(-7px)}}
.iris{animation:ir 3.6s .2s both}@keyframes ir{0%,100%{transform:none}20%{transform:translateX(-4px)}55%{transform:translateX(4px)}}""",
 shadow(54) + '<g class="sp" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"><path d="M4 132h24M-4 154h26M8 176h18"/></g>' + '<g class="l">' + limb("M84 200v14", "#5C479C", 11) + shoe(82, 221, "#F2A93B") + '</g><g class="r">' + limb("M130 200v14", "#5C479C", 11) + shoe(130, 221, "#F2A93B") + '</g>'
 + '<g class="bd" style="transform-origin:108px 222px">' + puff(192, 92, 6, "w1") + puff(196, 84, 7, "w2") + puff(190, 78, 5, "w3", "opacity:0")
 + '<path d="M58 128c-22 -92 122 -92 100 0" stroke="#F5E7D2" stroke-width="11" fill="none" stroke-linecap="round" filter="url(#k)"/><circle cx="59" cy="128" r="8" fill="#5C479C"/><circle cx="157" cy="128" r="8" fill="#5C479C"/>'
 + f'<path d="M138 122q26 -2 36 -24l22 13q-8 38 -42 52z" fill="{C}" filter="url(#k)"/><rect x="170" y="93" width="32" height="14" rx="5" transform="rotate(31 186 100)" fill="#F2C14E" filter="url(#k)"/><circle cx="191" cy="90" r="5.5" fill="#EF6A55" filter="url(#k)"/>'
 + f'<path d="M108 86q42 0 54 62q4 26 12 42q4 14 -12 14h-108q-16 0 -12 -14q8 -16 12 -42q12 -62 54 -62z" fill="{C}" filter="url(#c)"/><rect x="42" y="193" width="132" height="13" rx="6.5" fill="#C9D3D0" filter="url(#k)"/><path d="M76 101q32 -12 64 0" stroke="#fff" stroke-width="4" opacity=".45" fill="none" stroke-linecap="round"/>'
 + hat(108, 93, .98, 8) + cheeks(108, 146, 19, 1.1) + eye(89, 146, 1.1) + ooh(107, 152, 1.05) + f'<path d="M80 128q8 -7 16 -2" stroke="{INK}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M122 114q13 -9 25 -1" stroke="{INK}" stroke-width="3.2" fill="none" stroke-linecap="round"/>'
 + limb("M54 164q-20 0 -22 -14", C) + hand(31, 148, C) + limb("M168 170q4 18 -20 18", C, 12)
 + '<g class="mg" style="transform-origin:134px 146px"><path d="M137 168l4 16" stroke="#7A4A2C" stroke-width="9" stroke-linecap="round" filter="url(#k)"/><circle cx="134" cy="144" r="24" fill="#EAF7FF"/><g class="iris" style="transform-origin:134px 144px">' + f'<circle cx="134" cy="145" r="15.5" fill="{INK}"/><circle cx="139" cy="139" r="5.4" fill="#fff"/><circle cx="129" cy="151" r="2.6" fill="#fff" opacity=".6"/></g>' + '<circle cx="134" cy="144" r="24" fill="none" stroke="#F2C14E" stroke-width="6.5" filter="url(#k)"/><path d="M119 135q4 -8 12 -9" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/>'
 + hand(142, 187, C, 10) + '</g>' + '</g>', size=.92)

# ---- Curious All-rounder: a pepper mill that gives everything a twist, sniffing a dragon fruit it has never met.
C = "#1B8794"; W = "#D59A5E"
seeds = "".join(f'<circle cx="{x}" cy="{y}" r="1.7" fill="{INK}"/>' for x, y in [(163, 160), (171, 156), (179, 161), (166, 168), (175, 168), (183, 169), (161, 176), (170, 177), (179, 177), (166, 185), (175, 185)])
A["curious_allrounder"] = svg("A petrol-blue pepper mill twisting its wooden head and sniffing a dragon fruit",
 """.hd{animation:tw .9s 3 ease-in-out both}@keyframes tw{0%,100%{transform:none}25%{transform:skewX(-5deg) scaleX(.93)}50%{transform:scaleX(1.05)}75%{transform:skewX(5deg) scaleX(.93)}}
.ck{animation:ck .9s 3 linear both}@keyframes ck{0%{transform:scaleX(1)}25%{transform:scaleX(.4)}50%{transform:scaleX(1.05)}75%{transform:scaleX(.4)}100%{transform:scaleX(1)}}
.df{animation:df 2.8s 2.8s ease-in-out both}@keyframes df{0%,100%{transform:none}28%,34%,40%,46%,62%{transform:translate(-3px,-11px) rotate(-8deg)}31%,37%,43%{transform:translate(-5px,-13px) rotate(-11deg)}}
.bd{animation:lean 2.8s 2.8s ease-in-out both}@keyframes lean{0%,100%{transform:none}28%,62%{transform:rotate(3.5deg)}}
.wo{animation:wo 1s 4.7s both}@keyframes wo{0%{opacity:0;transform:scale(.3)}40%{opacity:1;transform:scale(1.2)}100%{opacity:1;transform:none}}""",
 shadow(48, 104) + foot(86, 222, "#8A522A", 15) + foot(122, 222, "#8A522A", 15) + '<g class="bd" style="transform-origin:104px 222px">'
 + limb("M66 178q-20 -2 -23 14", C, 12) + hand(43, 193, C)
 + f'<path d="M76 214q-9 0 -8 -9q1 -12 5 -21q-19 -14 -19 -39q0 -32 50 -32t50 32q0 25 -19 39q4 9 5 21q1 9 -8 9z" fill="{C}" filter="url(#c)"/><path d="M74 184q30 8 60 0" stroke="{W}" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M71 203q33 8 66 0" stroke="#0F5F69" stroke-width="3.5" fill="none" stroke-linecap="round" opacity=".7"/>'
 + f'<g class="hd" style="transform-origin:104px 112px"><rect x="78" y="104" width="52" height="13" rx="6" fill="#C9D3D0" filter="url(#k)"/><path d="M70 104q-2 -22 34 -23q36 1 34 23q-34 9 -68 0z" fill="{W}" filter="url(#c)"/>' + hat(104, 84, .92, -4)
 + '<g class="ck" style="transform-origin:104px 92px"><path d="M136 94h26" stroke="#C9D3D0" stroke-width="6" stroke-linecap="round" filter="url(#k)"/><circle cx="165" cy="87" r="8" fill="#EF6A55" filter="url(#k)"/></g></g>'
 + face(104, 144, 18, 1.08, ooh)
 + '<g class="wo" style="transform-origin:190px 128px"><path d="M182 134l-3 -12M192 132l3 -13M201 138l9 -9" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/></g>'
 + '<g class="df" style="transform-origin:160px 190px"><path d="M153 152l-9 -10l14 3zM163 143l-1 -14l9 11zM178 142l7 -12l3 14zM190 153l13 -5l-7 13zM194 170l13 2l-11 8zM150 170l-12 -1l9 9zM187 188l9 9l-14 -2zM155 188l-8 9l13 -2z" fill="#7CC25B" stroke="#7CC25B" stroke-width="3" stroke-linejoin="round"/><ellipse cx="172" cy="169" rx="25" ry="28" fill="#E8437F" filter="url(#k)"/><ellipse cx="172" cy="170" rx="18" ry="21" fill="#FFF7FA"/>' + seeds
 + limb("M146 182q6 14 14 14", C, 12) + hand(163, 195, C) + '</g></g>', wait=1.5)

# ---- Curious Simmerer: a fermenting jar in round glasses. A slow experiment, bubbling away, tasted at the end.
bub = "".join(f'<g class="u" style="animation-delay:{d}s"><circle cx="{x}" cy="{y}" r="{r}" fill="#fff" opacity=".85"/></g>' for x, y, r, d in [(70, 196, 4, .1), (152, 198, 4.5, .5), (155, 194, 3, 1.3), (66, 200, 2.8, 1.7), (150, 202, 2.6, 2.1)])
A["curious_simmerer"] = svg("A glass jar of pickled vegetables in round glasses, bubbling slowly and tasting its own experiment",
 """.u{animation:up 2.6s 3 ease-in both}@keyframes up{0%{opacity:0;transform:translateY(0)}15%{opacity:1}85%{opacity:1}100%{opacity:0;transform:translateY(-78px)}}
.ld{animation:bp 2.6s 2 1s both}@keyframes bp{0%,54%,100%{transform:none}62%{transform:translateY(-12px) rotate(-6deg)}74%{transform:translateY(-3px) rotate(2deg)}}
.pf{animation:pf 2.6s 2 1s both}@keyframes pf{0%,56%{opacity:0;transform:scale(.3)}68%{opacity:1}100%{opacity:0;transform:translate(14px,-18px) scale(1.3)}}
.v{animation:dr 3.2s 2 ease-in-out both}.v2{animation:dr 3.2s 2 ease-in-out both reverse}@keyframes dr{50%{transform:translateY(-6px) rotate(5deg)}}
.sn{animation:sn 3s 2.8s ease-in-out both}@keyframes sn{0%,100%{transform:none}32%,70%{transform:rotate(-86deg)}}.gl{animation:gl .8s 4s both}@keyframes gl{0%,100%{transform:none}50%{transform:translateY(-4px)}}
.mo{animation:mo .2s 6 3.8s alternate ease-in-out both}@keyframes mo{to{transform:scale(1.12,.55)}}.ey{animation:ey 1.2s 3.9s both}@keyframes ey{0%,100%{transform:none}15%,75%{transform:scaleY(.12)}}""",
 shadow(56) + foot(86, 224, "#D9B48A", 16) + foot(134, 224, "#D9B48A", 16)
 + limb("M56 172q-20 2 -22 22", "#D9B48A", 12) + hand(34, 196, "#D9B48A")
 + '<rect x="50" y="106" width="120" height="112" rx="30" fill="#DDF1F0" filter="url(#c)"/><path d="M57 134q53 -9 106 0v54q0 23 -23 23h-60q-23 0 -23 -23z" fill="#F08BA0"/><path d="M57 134q53 -9 106 0q-53 10 -106 0z" fill="#F9B5C2"/>'
 + '<g class="v" style="transform-origin:80px 196px"><circle cx="76" cy="195" r="11" fill="#fff" stroke="#D8466A" stroke-width="4"/></g><g class="v2" style="transform-origin:140px 196px"><circle cx="143" cy="192" r="10" fill="#FF9B4A"/><circle cx="143" cy="192" r="4" fill="#FFC184"/></g><g class="v2" style="transform-origin:110px 200px"><path d="M100 203q10 -10 21 -2" stroke="#6CB36A" stroke-width="7" fill="none" stroke-linecap="round"/></g><g class="v" style="transform-origin:66px 158px"><circle cx="66" cy="160" r="6" fill="#FF9B4A"/><path d="M150 164q6 -7 9 2" stroke="#6CB36A" stroke-width="5" fill="none" stroke-linecap="round"/></g>' + bub
 + '<path d="M62 124v64" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".75"/>'
 + '<rect x="60" y="92" width="100" height="18" rx="5" fill="#A7CFCD"/>'
 + '<g class="ld" style="transform-origin:74px 104px"><g class="pf" style="transform-origin:166px 92px;opacity:0"><circle cx="168" cy="92" r="6" fill="#fff"/><circle cx="177" cy="88" r="4.5" fill="#fff"/></g><rect x="58" y="86" width="104" height="19" rx="9.5" fill="#F2C14E" filter="url(#k)"/>' + hat(110, 88, 1.0, 6) + '</g><rect x="54" y="102" width="112" height="9" rx="4.5" fill="#E58B4B" filter="url(#k)"/><path d="M160 96q12 6 8 24" stroke="#A9B4B1" stroke-width="4" fill="none" stroke-linecap="round"/>'
 + cheeks(110, 152, 21, 1.1) + '<g class="mo" style="transform-origin:110px 166px">' + smile(110, 153, 1.05) + '</g>'
 + f'<g class="gl"><g fill="#fff" fill-opacity=".34" stroke="{INK}" stroke-width="4"><circle cx="89" cy="150" r="16.5"/><circle cx="131" cy="150" r="16.5"/></g><path d="M105.5 148q4.500 -4 9 0M73 146l-12 -4M147 146l12 -4" stroke="{INK}" stroke-width="4" fill="none" stroke-linecap="round"/><g class="ey" style="transform-origin:110px 150px">' + eye(89, 150, 1.05) + eye(131, 150, 1.05) + '</g></g>'
 + limb("M164 182q12 6 22 -4", "#D9B48A", 12) + '<g class="sn" style="transform-origin:186px 178px">' + limb("M186 178l2 -18", "#D9B48A", 12) + '<path d="M188 158l-3 -30" stroke="#A9B4B1" stroke-width="5" stroke-linecap="round" filter="url(#k)"/><ellipse cx="184" cy="118" rx="9.500" ry="12" fill="#C9D3D0" filter="url(#k)"/><ellipse cx="184" cy="116" rx="6" ry="7" fill="#F08BA0"/>' + hand(188, 158, "#D9B48A") + '</g>', wait=2.2)

# ---- Globetrotting Sprinter: the moka pot off to catch a train. Backpack, stickers, sunglasses.
C = "#CBD5D8"
A["globetrotting_sprinter"] = svg("A moka pot running with a sticker-covered backpack and sunglasses",
 """.l{animation:run .2s 6 alternate ease-in-out both}.r{animation:run .2s 6 alternate-reverse ease-in-out both}@keyframes run{from{transform:rotate(34deg)}to{transform:rotate(-30deg)}}
.b{animation:hop .2s 6 alternate ease-out both}@keyframes hop{to{transform:translateY(-7px) rotate(3deg)}}.bp{animation:bpk .2s 6 .08s alternate both}@keyframes bpk{to{transform:translateY(-6px) rotate(-5deg)}}
.t1,.t2,.t3{animation:tr .5s 3 linear both}.t2{animation-delay:.16s}.t3{animation-delay:.32s}@keyframes tr{0%{opacity:0;transform:translate(22px,4px) scale(.5)}30%{opacity:1}100%{opacity:0;transform:translate(-26px,-8px) scale(1.2)}}
.wv{animation:wv .3s 6 3.3s alternate ease-in-out both}@keyframes wv{to{transform:rotate(-26deg)}}.sg{animation:sg 1.9s 1.5s ease-in-out both}@keyframes sg{0%,100%{transform:none}18%,70%{transform:translateY(10px)}}""",
 shadow(56, 116) + puff(26, 208, 8, "t1") + puff(16, 192, 6, "t2", "opacity:0") + puff(30, 222, 6, "t3", "opacity:0")
 + '<g class="l" style="transform-origin:102px 190px">' + limb("M102 190l-4 20", "#8FA0A6", 11) + shoe(98, 219, "#EF6A55", r=8) + '</g><g class="r" style="transform-origin:134px 190px">' + limb("M134 190l6 20", "#8FA0A6", 11) + shoe(142, 219, "#EF6A55", r=-8) + '</g>'
 + '<g class="b" style="transform-origin:116px 200px"><g class="bp" style="transform-origin:64px 150px"><path d="M58 106q2 -14 12 -12" stroke="#A65F1E" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="36" y="104" width="50" height="80" rx="19" fill="#EE9A3A" filter="url(#c)"/><rect x="38" y="142" width="38" height="33" rx="11" fill="#F7B95F" filter="url(#k)"/><circle cx="54" cy="122" r="9" fill="#4AA3E0"/><path d="M45 122h18M54 113q-6 9 0 18M54 113q6 9 0 18" stroke="#fff" stroke-width="1.700" fill="none"/><rect x="42" y="150" width="15" height="12" rx="3" fill="#EF6A55" transform="rotate(-10 50 156)"/><path d="M62 160l4.500 -9l4.500 9z" fill="#2F9E8F"/></g>'
 + limb("M88 150q-18 10 -24 -2", "#8FA0A6", 11) + hand(64, 147, "#E3EAEC")
 + f'<path d="M80 136h74l8 50q1 12 -11 12h-68q-12 0 -11 -12z" fill="{C}" filter="url(#c)"/><path d="M104 142l-3 48M130 142l3 48" stroke="#8FA0A6" stroke-width="2.500" opacity=".55"/>'
 + f'<path d="M154 78l26 -8q3 0 2 3l-14 26z" fill="{C}" filter="url(#k)"/><path d="M72 74h90l-9 54h-72z" fill="#E3EAEC" filter="url(#c)"/><rect x="78" y="124" width="78" height="14" rx="7" fill="#5B6D74" filter="url(#k)"/><path d="M70 76q47 -26 94 0z" fill="{C}" filter="url(#k)"/>'
 + hat(116, 66, .95, 7) + f'<path d="M84 138q24 22 56 58" stroke="#A65F1E" stroke-width="7" fill="none" stroke-linecap="round"/>' + cheeks(116, 100, 18, 1.0) + eye(99, 95, .95) + eye(133, 95, .95) + brows(116, 95, 17, .95) + smile(116, 101, 1.05)
 + f'<g class="sg" style="transform-origin:116px 94px"><path d="M84 86h64" stroke="{INK}" stroke-width="5" stroke-linecap="round"/><path d="M86 86h27q1 18 -13 18t-14 -18zM119 86h27q0 18 -14 18t-13 -18z" fill="{INK}"/><path d="M91 91l7 -1M124 91l7 -1" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/></g>'
 + '<g class="wv" style="transform-origin:156px 150px">' + limb("M156 150q22 -6 28 -30", "#8FA0A6", 11) + hand(185, 116, "#E3EAEC", 11) + '</g></g>')

# ---- Globetrotting All-rounder: a stacked lunch tin. Every layer opens on another country.
def clips(y): return ''.join(f'<rect x="{x}" y="{y}" width="9" height="17" rx="3.5" fill="#D5DCDA" filter="url(#k)"/>' for x in (54, 157))
def tier(y, col, cls, food): return f'<g class="{cls}">' + food + f'<rect x="58" y="{y}" width="104" height="38" rx="13" fill="{col}" filter="url(#c)"/>' + clips(y + 12) + '</g>'
noodle = '<g fill="none" stroke="#F6D57A" stroke-width="5" stroke-linecap="round"><path d="M70 {a}q8 -14 16 0t16 0t16 0t16 0t14 0"/><path d="M76 {b}q8 -12 16 0t16 0t16 0t16 0"/></g>'
A["globetrotting_allrounder"] = svg("A stacked lunch tin with a suitcase, its layers lifting to show a dish from a different country in each",
 """.t1{animation:u1 4.2s .2s cubic-bezier(.4,1.3,.5,1) both}@keyframes u1{0%,8%{transform:none}22%,76%{transform:translateY(-15px)}94%,100%{transform:none}}
.t2{animation:u2 4.2s .2s cubic-bezier(.4,1.3,.5,1) both}@keyframes u2{0%,8%{transform:none}22%{transform:translateY(-15px)}36%,68%{transform:translateY(-31px)}86%,100%{transform:none}}
.top{transform-origin:62px 92px;animation:u3 4.2s .2s cubic-bezier(.4,1.3,.5,1) both}@keyframes u3{0%,8%{transform:none}22%{transform:translateY(-15px)}36%{transform:translateY(-31px)}48%,62%{transform:translateY(-38px) rotate(-5deg)}72%{transform:translateY(-31px)}86%,100%{transform:none}}
.sc{animation:sc 1.05s 4 .2s ease-in-out both}@keyframes sc{50%{transform:rotate(-5deg)}}.wv{animation:wv .3s 4 4.3s alternate both}@keyframes wv{to{transform:rotate(-24deg)}}""",
 shadow(62, 112) + foot(88, 223, "#D9574A", 17) + foot(132, 223, "#D9574A", 17)
 + '<g class="sc" style="transform-origin:34px 184px"><path d="M24 186v-8q0 -5 5 -5h10q5 0 5 5v8" stroke="#7A4A2C" stroke-width="4.500" fill="none"/><rect x="8" y="184" width="50" height="38" rx="8" fill="#2F9E8F" filter="url(#c)"/><path d="M18 185v36M48 185v36" stroke="#1F7468" stroke-width="3.500"/><circle cx="33" cy="198" r="7" fill="#F2C14E"/><path d="M28 212h10" stroke="#fff" stroke-width="3.500" stroke-linecap="round"/><path d="M26 198h14" stroke="#EF6A55" stroke-width="3"/></g>'
 + tier(178, "#EF6A55", "t0", '<g><path d="M66 182q46 -15 92 0z" fill="#F2B632"/><path d="M80 175q6 -9 13 -1" stroke="#FF8A5C" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="112" cy="173" r="4.500" fill="#6CB36A"/><circle cx="124" cy="175" r="3.500" fill="#6CB36A"/><path d="M132 175q6 -9 13 0" stroke="#FF8A5C" stroke-width="6" fill="none" stroke-linecap="round"/></g>')
 + tier(140, "#F2C14E", "t1", '<g><path d="M70 145q-2 -19 15 -19t15 19zM98 145q-2 -19 15 -19t15 19zM124 145q-2 -19 14 -19t14 19z" fill="#F6D9A0" stroke="#D9A45A" stroke-width="2"/><path d="M75 128q9 -9 19 0M103 128q9 -9 19 0M129 128q8 -9 17 0" stroke="#6CB36A" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="86" cy="128" r="3.500" fill="#EF6A55"/><circle cx="113" cy="127" r="3.500" fill="#EF6A55"/><circle cx="138" cy="128" r="3.500" fill="#EF6A55"/></g>')
 + limb("M62 158q-16 4 -26 16", "#F2C14E", 12) + hand(34, 176, "#F2C14E")
 + '<g class="t2">' + tier(92, "#4FA9C9", "", noodle.replace("{a}", "92").replace("{b}", "85") + '<path d="M104 84q6 -8 12 0" stroke="#FF8A5C" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="138" cy="84" r="4" fill="#6CB36A"/>') + '<rect x="58" y="92" width="104" height="50" rx="14" fill="#4FA9C9" filter="url(#c)"/>' + face(110, 116, 20, 1.0) + clips(108) + '</g>'
 + '<g class="top"><g transform="translate(0 -10) rotate(-7 62 92)"><path d="M56 92q4 -19 54 -19t54 19q0 5 -5 5h-98q-5 0 -5 -5z" fill="#F7EBDD" filter="url(#k)"/>' + hat(110, 77, .98, -5) + '</g></g>'
 + '<g class="wv" style="transform-origin:160px 160px">' + limb("M160 160q20 -4 26 -26", "#F2C14E", 12) + hand(187, 131, "#F2C14E", 10.5) + '</g>', size=.85, wait=1.4)

# ---- Globetrotting Simmerer: a tagine that takes the slow way round the world, lifted by a chef hat full of steam.
C = "#CF6B3D"
hatb = '<path d="M62 74c-40 -4 -38 -52 2 -54c8 -28 74 -30 88 -4c42 -6 50 48 8 58z" fill="#FFF6E6" filter="url(#c)"/><path d="M84 70q-12 -24 -2 -52M136 70q14 -24 4 -53M110 72v-60" stroke="#E9A08A" stroke-width="7" fill="none" stroke-linecap="round" opacity=".75"/><path d="M62 68q48 14 98 0l-4 20q-45 12 -90 0z" fill="#EF6A55" filter="url(#k)"/>'
A["globetrotting_simmerer"] = svg("A terracotta tagine floating by under a giant chef hat, like a hot-air balloon, reading a map",
 """.fl{animation:fl 3.4s 2 ease-in-out both}@keyframes fl{0%,100%{transform:none}50%{transform:translateY(-9px) rotate(1.500deg)}}
.hb{animation:hb 1.700s 4 ease-in-out both}@keyframes hb{50%{transform:scale(1.035,.98)}}
.c1{animation:c1 6.800s linear both}@keyframes c1{from{transform:translateX(40px)}to{transform:translateX(-10px)}}.c2{animation:c2 6.800s linear both}@keyframes c2{from{transform:translateX(18px)}to{transform:translateX(-10px)}}
.p1,.p2{animation:pu 1.700s 4 ease-out both}.p2{animation-delay:.85s}@keyframes pu{0%{opacity:0;transform:translateY(10px) scale(.4)}40%{opacity:1}100%{opacity:0;transform:translateY(-12px) scale(1)}}
.fl1{animation:lg 1.700s 4 ease-in-out both}.fl2{animation:lg 1.700s 4 .3s ease-in-out both}@keyframes lg{50%{transform:rotate(9deg)}}.sh{animation:shh 3.4s 2 ease-in-out both}@keyframes shh{50%{transform:scaleX(.8);opacity:.12}}.mp{animation:mp 3.4s 2 ease-in-out both}@keyframes mp{50%{transform:rotate(-4deg)}}""",
 shadow(38) + puff(20, 112, 9, "c1", "opacity:.95") + puff(196, 116, 8, "c2", "opacity:.95")
 + '<g class="fl" style="transform-origin:110px 40px"><path d="M70 86l-12 96M150 86l12 96" stroke="#7A4A2C" stroke-width="3" stroke-linecap="round"/><g class="hb" style="transform-origin:110px 84px"><g transform="translate(0 7)">' + hatb + '</g></g>'
 + puff(108, 96, 5, "p1") + puff(112, 94, 4, "p2", "opacity:0")
 + '<g class="fl1" style="transform-origin:92px 206px">' + limb("M92 204v10", C, 11) + foot(90, 219, "#8E3F1E", 13) + '</g><g class="fl2" style="transform-origin:128px 206px">' + limb("M128 204v10", C, 11) + foot(131, 219, "#8E3F1E", 13) + '</g>'
 + f'<path d="M110 100q9 0 10 8q3 38 40 66q4 8 -6 9h-88q-10 -1 -6 -9q37 -28 40 -66q1 -8 10 -8z" fill="{C}" filter="url(#c)"/><circle cx="110" cy="103" r="8" fill="#F2C14E" filter="url(#k)"/>'
 + '<path d="M99 127q11 5 22 0" stroke="#FCE3BF" stroke-width="4" fill="none" stroke-linecap="round"/>'
 + '<path d="M48 180h124q6 0 5 7q-5 23 -32 23h-70q-27 0 -32 -23q-1 -7 5 -7z" fill="#B9552B" filter="url(#c)"/>' + ''.join(f'<circle cx="{x}" cy="{197 + (abs(x-110)<40)*1.5}" r="3.4" fill="{c}"/>' for x, c in zip(range(65, 160, 15), ['#FCE3BF', '#5FC0B4'] * 4)) + ''
 + face(110, 151, 16, 1.06, calm)
 + limb("M62 178q-14 -6 -18 -18", C, 10) + hand(43, 158, C, 8.5)
 + '<g class="mp" style="transform-origin:166px 170px"><g transform="rotate(9 176 158)"><path d="M156 142l13 -5l13 5l13 -5v34l-13 5l-13 -5l-13 5z" fill="#FFFDF6" filter="url(#k)"/><path d="M169 138v33M182 142v33" stroke="#D8CDB8" stroke-width="2"/><path d="M160 164q9 -14 17 -7t14 -8" stroke="#EF6A55" stroke-width="3" fill="none" stroke-dasharray="4 4" stroke-linecap="round"/><circle cx="191" cy="148" r="3.500" fill="#EF6A55"/></g>' + limb("M156 180q6 -2 8 -10", C, 10) + hand(163, 170, C, 8.5) + '</g></g>', size=.88)

if __name__ == "__main__":
    if len(sys.argv) > 1:
        os.makedirs(sys.argv[1], exist_ok=True)
        for k, v in A.items(): open(f"{sys.argv[1]}/{k}.svg", "w").write(v)
    out = "// GENERATED by tools/chefs/build.py. Don't edit here.\n// The nine chef characters: one drawing per chef type, each with its own move.\nexport const CHEF_SVG: Record<string, string> = " + json.dumps(A, ensure_ascii=False, indent=1) + ";\n"
    open(ROOT + "/tavola-app/src/lib/chef-svg.ts", "w").write(out)
    print(len(A), "characters,", len(out) // 1024, "KB")
