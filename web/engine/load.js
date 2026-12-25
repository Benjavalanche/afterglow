/* one place that lists every script, shared by the player, the gallery and the tests */
(function () {
  const base = document.currentScript.src.replace(/engine\/load\.js.*$/, '');
  const files = ['engine/core.js', 'engine/gl.js', 'engine/settings.js', 'engine/traits.js', 'engine/plays.js', 'engine/player.js', 'engine/overlay.js', 'engine/world.js', 'engine/samples.js', 'engine/feeds.js',
    'savers/classic.js', 'savers/retro.js', 'savers/nerd.js', 'savers/systems.js', 'savers/maker.js', 'savers/games.js', 'savers/screen.js', 'savers/art.js',
    'savers/nature.js', 'savers/winter.js', 'savers/places.js', 'savers/music.js', 'savers/physics.js', 'savers/space.js', 'savers/science.js', 'savers/clocks.js', 'savers/info.js', 'savers/more.js', 'savers/more2.js', 'savers/more3.js', 'savers/more4.js', 'savers/more5.js', 'savers/more6.js', 'savers/live1.js', 'savers/live2.js', 'savers/live3.js', 'savers/live4.js'];
  document.write(files.map((f) => `<script src="${base}${f}"><\/script>`).join(''));
})();
