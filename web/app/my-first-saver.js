/* Your first screensaver. Change something, save, and press "Look again" in Afterglow.

   AG.add describes a saver; make(S) sets it up and returns draw(t, dt), which paints one frame.
     S.g       a canvas 2D context           S.W, S.H   its size in pixels
     S.u       1 on a 1080p screen, 2 on 4K: multiply sizes by it and they fit every display
     S.o       the options below             S.P.at(x)  a colour from the chosen palette, x from 0 to 1
     S.R       random numbers: S.R() is 0 to 1, S.R.f(a, b) lies between a and b
     S.glow    a soft light: S.glow(x, y, radius, colour)
     S.audio   bass, mid, treble and level, each 0 to 1, following the music
   The built-in ones in the "web/savers" folder of the program are written the same way. */
AG.add({
  id: 'my-first-saver',
  name: 'My First Saver',
  desc: 'Little lights that circle the middle of the screen. Made to be changed.',
  tags: ['example', 'lights'],
  opts: { pal: 'Afterglow', count: [10, 400, 120, 'How many'], size: [2, 30, 9, 'Size'] },
  make(S) {
    const dots = Array.from({ length: S.o.count }, (_, i) => ({ far: 0.1 + 0.4 * Math.sqrt(S.R()), at: S.R() * 6.28, speed: S.R.f(0.1, 0.5), tint: i / S.o.count }));
    return {
      draw(t) {
        S.fade(0.08);                                       // darken the last frame a little, so everything leaves a trail
        for (const d of dots) {
          const a = d.at + t * d.speed, x = S.W / 2 + Math.cos(a) * d.far * S.W * 0.9, y = S.H / 2 + Math.sin(a * 1.3) * d.far * S.H * 1.6;
          S.glow(x, y, S.o.size * 3 * S.u, S.P.at(d.tint), 0.8);
        }
      },
    };
  },
});
