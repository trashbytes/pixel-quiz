/* global m, pica, image */

var root = document.body;

var pica = new pica({ tile: 256 });

function open_fullscreen() {
  if (document.documentElement.requestFullscreen) {
    document.documentElement.requestFullscreen();
  } else if (document.documentElement.webkitRequestFullscreen) {
    document.documentElement.webkitRequestFullscreen();
  } else if (document.documentElement.msRequestFullscreen) {
    document.documentElement.msRequestFullscreen();
  }
}

function close_fullscreen() {
  if (window.fullScreen || (window.innerWidth == screen.width && window.innerHeight == screen.height)) {
    if (document.exitFullscreen) {
      document.exitFullscreen();
    } else if (document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    } else if (document.msExitFullscreen) {
      document.msExitFullscreen();
    }
  }
}

var SETTINGS_KEY = 'pixel-quiz-settings';

var SETTINGS_DEFAULTS = {
  secondsPerStep: 5,
  steps: 5,
  startCoarseness: 'medium',
  countdown: 3,
  randomOrder: true,
};

// Multipliers on the original 1.75 baseline: medium reproduces the 2021 look exactly, fine halves the
// block size (image resolves sooner), coarse nearly doubles it.
var COARSENESS_FACTORS = {
  fine: 0.875,
  medium: 1.75,
  coarse: 3.5,
};

function clamp_setting_number(value, min, max, fallback) {
  if (typeof value !== 'number' || !isFinite(value)) {
    return fallback;
  }
  var clamped = Math.min(max, Math.max(min, value));
  return Math.round(clamped);
}

function normalize_settings(raw) {
  var source = raw && typeof raw === 'object' ? raw : {};
  return {
    secondsPerStep: clamp_setting_number(
      source.secondsPerStep,
      1,
      20,
      SETTINGS_DEFAULTS.secondsPerStep
    ),
    steps: clamp_setting_number(source.steps, 3, 10, SETTINGS_DEFAULTS.steps),
    startCoarseness:
      source.startCoarseness === 'fine' ||
      source.startCoarseness === 'medium' ||
      source.startCoarseness === 'coarse'
        ? source.startCoarseness
        : SETTINGS_DEFAULTS.startCoarseness,
    countdown:
      source.countdown === 0 || source.countdown === 3 || source.countdown === 5
        ? source.countdown
        : SETTINGS_DEFAULTS.countdown,
    randomOrder:
      typeof source.randomOrder === 'boolean'
        ? source.randomOrder
        : SETTINGS_DEFAULTS.randomOrder,
  };
}

function read_settings() {
  var raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(SETTINGS_KEY));
  } catch (err) {
    raw = null;
  }
  return normalize_settings(raw);
}

function save_settings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    // Storage can be unavailable; the in-memory settings still work.
  }
}

var settings = read_settings();
// Rewrite once so a partially malformed stored object gets replaced by the normalized values.
save_settings();

var settings_open = false;

function update_setting(key, value) {
  settings[key] = value;
  save_settings();
  m.redraw();
}

function open_settings() {
  settings_open = true;
  m.redraw();
}

function close_settings() {
  settings_open = false;
  m.redraw();
}

var COARSENESS_ORDER = ['fine', 'medium', 'coarse'];

var PRESETS = [
  { key: 'relaxed', secondsPerStep: 8, steps: 4, startCoarseness: 'medium' },
  { key: 'standard', secondsPerStep: 5, steps: 5, startCoarseness: 'medium' },
  { key: 'brutal', secondsPerStep: 3, steps: 7, startCoarseness: 'coarse' },
];

// Each preset is a point in a three-axis space (time per step, step count, start coarseness). To make
// the axes comparable, every deviation is divided by the span the presets themselves cover on that
// axis -- one "unit" then means "as far as the presets spread here". Without that, a two-second
// difference would drown out a coarseness change.
var PRESET_SPANS = (function () {
  var times = [];
  var steps = [];
  var coarseness = [];
  for (var i = 0; i < PRESETS.length; i++) {
    times.push(PRESETS[i].secondsPerStep);
    steps.push(PRESETS[i].steps);
    coarseness.push(COARSENESS_ORDER.indexOf(PRESETS[i].startCoarseness));
  }
  return {
    secondsPerStep: Math.max.apply(null, times) - Math.min.apply(null, times) || 1,
    steps: Math.max.apply(null, steps) - Math.min.apply(null, steps) || 1,
    coarseness: Math.max.apply(null, coarseness) - Math.min.apply(null, coarseness) || 1,
  };
})();

function preset_distance(preset) {
  var dt = (settings.secondsPerStep - preset.secondsPerStep) / PRESET_SPANS.secondsPerStep;
  var ds = (settings.steps - preset.steps) / PRESET_SPANS.steps;
  var dc =
    (COARSENESS_ORDER.indexOf(settings.startCoarseness) -
      COARSENESS_ORDER.indexOf(preset.startCoarseness)) /
    PRESET_SPANS.coarseness;
  return Math.sqrt(dt * dt + ds * ds + dc * dc);
}

// Returns the index of the preset the current settings equal exactly (-1 if none) and the index of the
// nearest one. A nearest preset is only hinted at when nothing matches exactly -- an active preset must
// stay unambiguous.
function preset_match() {
  var exact = -1;
  var closest = 0;
  var best = Infinity;
  for (var i = 0; i < PRESETS.length; i++) {
    var distance = preset_distance(PRESETS[i]);
    if (distance === 0) {
      exact = i;
    }
    if (distance < best) {
      best = distance;
      closest = i;
    }
  }
  return { exact: exact, closest: closest };
}

function apply_preset(preset) {
  settings.secondsPerStep = preset.secondsPerStep;
  settings.steps = preset.steps;
  settings.startCoarseness = preset.startCoarseness;
  save_settings();
  m.redraw();
}

function preset_buttons() {
  var match = preset_match();
  return PRESETS.map(function (preset, index) {
    var is_closest = match.exact < 0 && match.closest === index;
    return m(
      'button.preset',
      {
        class: is_closest ? 'preset preset--closest' : 'preset',
        'aria-pressed': match.exact === index ? 'true' : 'false',
        title: is_closest ? t('settings.preset.closest') : undefined,
        onclick: function () {
          apply_preset(preset);
        },
      },
      t('settings.preset.' + preset.key)
    );
  });
}

function settings_seg(current, options, onchange) {
  return m(
    'div.seg',
    options.map(function (option) {
      return m(
        'button',
        {
          'aria-pressed': current === option.value ? 'true' : 'false',
          onclick: function () {
            onchange(option.value);
          },
        },
        option.label
      );
    })
  );
}

window.onkeydown = function (press) {
  if (press.code === 'Escape' && settings_open) {
    close_settings();
    return;
  }
  if (settings_open) {
    return;
  }
  if (press.code === 'ArrowLeft' || press.code === 'PageUp' || press.code === 'Period') {
    document.querySelectorAll('.click-prev').forEach(function (node) {
      node.click();
    });
  }
  if (press.code === 'ArrowRight' || press.code === 'PageDown' || press.code === 'F5') {
    document.querySelectorAll('.click-next').forEach(function (node) {
      node.click();
    });
  }
};

var reducer = window.ImageBlobReduce();
reducer._calculate_size = function (env) {
  var scale_factor = env.opts.max / Math.max(env.image.width, env.image.height);
  // if (scale_factor > 1) scale_factor = 1;
  env.transform_width = Math.max(Math.round(env.image.width * scale_factor), 1);
  env.transform_height = Math.max(Math.round(env.image.height * scale_factor), 1);
  env.scale_factor = scale_factor;

  return Promise.resolve(env);
};

var loop;

// Only grows: a point is booked when a guess is confirmed as correct. The value of the image that is
// currently revealing lives in current_worth and is shown separately, so nothing on screen has to
// count downwards except that one number.
var earned = 0;

var canvas;

var current_image = 0;
var current_worth = settings.steps;
var paused_worth = 0;
var render_level = 0;

var selected_images = [];
var prepared_images = [];

var progress = 0;
var timer;
var timer_display = 100;
// 0..1, derived from timer_display: how close the current step is to running out. Drives the shake
// amplitude of the card value so the drop reads as a consequence of the timer.
var timer_tension = 0;

var paused = false;
var resolved = false;
var loading = false;
var loaded = false;
var started = false;
var processing = false;

var countdown_active = false;
var countdown_value = 0;
var countdown_loop;

// One-shot animation state for the card chip: `card_generation` remounts the number so its entrance
// animation replays, `card_ghost` is the digit that just left and dissolves on its own.
var card_generation = 0;
var card_ghost = null;
var card_ghost_timer = null;
var earned_generation = 0;

function clear_card_ghost() {
  if (card_ghost_timer) {
    clearTimeout(card_ghost_timer);
  }
  card_ghost_timer = setTimeout(function () {
    card_ghost_timer = null;
    card_ghost = null;
    m.redraw();
  }, 700);
}

// The 2021 code interpolated over a fixed five steps: width / current_worth / 5 / 1.75. That curve is
// the tuned reference, so the divisors are anchored to it: the first frame is always 5 * 5 * factor and
// the last pixelated frame is always 1 * 5 * factor, no matter how many steps are configured. A higher
// step count only adds sampling points between those two ends. Keep it linear in the remaining worth --
// a quadratic curve happens to match the first frame and then resolves far too fast.
var REFERENCE_STEPS = 5;

function pixel_divisor(level) {
  var remaining = settings.steps - level;
  return remaining * REFERENCE_STEPS * COARSENESS_FACTORS[settings.startCoarseness];
}

function shuffle_images(list) {
  for (var i = list.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
}

function prepare_images() {
  loading = true;
  progress = 0;
  var prepared_count = 0;
  prepared_images = new Array(selected_images.length);
  selected_images.forEach(function (image, index) {
    reducer.toCanvas(image, { max: 1024 }).then(function (canvas) {
      prepared_images[index] = canvas;
      prepared_count++;
      progress = parseInt((prepared_count / selected_images.length) * 100);
      if (prepared_count === selected_images.length) {
        loading = false;
        loaded = true;
      }
      m.redraw();
    });
  });
}

function render_image() {
  if (started) {
    processing = true;
    canvas.classList.add('hidden');
    var image = prepared_images[current_image];
    canvas.classList.add('pixelated');
    canvas.classList.remove('average');
    if (!resolved && current_worth) {
      var divisor = pixel_divisor(render_level);
      canvas.width = Math.max(1, Math.round(image.width / divisor));
      canvas.height = Math.max(1, Math.round(image.height / divisor));
      pica
        .resize(image, canvas, {
          quality: 0,
        })
        .then(function () {
          canvas.classList.remove('hidden');
          processing = false;
        });
    } else {
      canvas.classList.remove('pixelated');
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext('2d').drawImage(image, 0, 0);
      canvas.classList.remove('hidden');
      processing = false;
    }
  }
}

// During the countdown nothing of the picture is shown but its average colour: the source is drawn into
// a 1x1 canvas, which the browser reduces to one pixel, and CSS stretches that pixel over the whole
// stage. It is a hint of the palette, not of the subject, and it keeps the first reveal step intact.
function render_average() {
  if (!started || !canvas) {
    return;
  }
  var image = prepared_images[current_image];
  if (!image) {
    return;
  }
  processing = true;
  canvas.classList.remove('hidden');
  canvas.classList.add('pixelated', 'average');
  canvas.width = 1;
  canvas.height = 1;
  canvas.getContext('2d').drawImage(image, 0, 0, 1, 1);
  processing = false;
}
function resolve_image() {
  paused = false;
  resolved = true;
  timer_display = 0;
  render_image();
}

function reset_timer(ret) {
  if (ret) {
    return settings.secondsPerStep * 1000;
  }
  timer = settings.secondsPerStep * 1000;
}

function next_pixelization() {
  if (current_worth > 0) {
    current_worth--;
    render_level = settings.steps - current_worth;
    card_ghost = current_worth + 1;
    card_generation++;
    clear_card_ghost();
    render_image();
  }
}

function reset_round_state() {
  current_worth = settings.steps;
  paused_worth = 0;
  render_level = 0;
  resolved = false;
  paused = false;
  timer_display = 100;
  timer_tension = 0;
  card_generation++;
  card_ghost = null;
}

function next_image() {
  if (current_image < prepared_images.length - 1) {
    open_fullscreen();
    current_image++;
    reset_round_state();
    render_image();
    start_countdown();
  } else {
    stop_countdown();
    window.location.href = '#!/gameover';
  }
}

function stop_game_loop() {
  reset_timer();
  if (loop) {
    clearInterval(loop);
  }
}

function start_game_loop() {
  stop_game_loop();
  loop = setInterval(function () {
    if (!processing) {
      timer -= 4;
      timer_display = 100 - (timer / reset_timer(true)) * 100;
      timer_tension = Math.min(1, Math.max(0, 1 - timer / reset_timer(true)));
      m.redraw();
      if (timer < 4) {
        reset_timer();
        timer_tension = 0;
        next_pixelization();
        if (current_worth === 0) {
          clearInterval(loop);
        }
      }
    }
  }, 4);
}

function stop_countdown() {
  if (countdown_loop) {
    clearInterval(countdown_loop);
    countdown_loop = null;
  }
  countdown_active = false;
  countdown_value = 0;
}

function start_countdown() {
  stop_game_loop();
  stop_countdown();
  if (settings.countdown > 0) {
    countdown_active = true;
    countdown_value = settings.countdown;
    render_average();
    countdown_loop = setInterval(function () {
      countdown_value--;
      if (countdown_value <= 0) {
        stop_countdown();
        // The countdown is over: hand the stage back to the reveal, which starts at the first step.
        render_image();
        start_game_loop();
      }
      m.redraw();
    }, 1000);
  } else {
    start_game_loop();
  }
}

function pause_round() {
  stop_game_loop();
  stop_countdown();
  paused = true;
  paused_worth = current_worth;
  if (paused_worth > 0 && !resolved) {
    render_level = 0;
    render_image();
  }
  m.redraw();
}

function Home() {
  close_fullscreen();
  var file_select;
  var disabled = false;

  function start_game() {
    earned = 0;
    prepare_images();
  }

  function settings_row(label, control, hint, label_for) {
    var label_attrs = label_for ? { for: label_for } : {};
    return m(
      'div.settings-row',
      m('label.settings-label', label_attrs, label),
      m('div.settings-control', control),
      hint ? m('div.settings-hint', hint) : undefined
    );
  }

  function settings_overlay() {
    return m(
      'div.settings-overlay',
      m(
        'div.settings-panel',
        {
          tabindex: '-1',
          oncreate: function (vnode) {
            vnode.dom.focus();
          },
        },
        m(
          'div.settings-head',
          m('h2.settings-title', t('settings.title'))
        ),
        m(
          'div.settings-body',
          settings_row(
            t('settings.language'),
            m(
              'div.select-wrap',
              m(
                'select.settings-select',
                {
                  id: 'setting-language',
                  onchange: function (e) {
                    set_language(e.target.value);
                    m.redraw();
                  },
                },
                [
                  { value: 'auto', label: t('settings.language.auto') + ' (' + LANGUAGE_NAMES[detected_language] + ')' },
                  { value: 'en', label: LANGUAGE_NAMES.en },
                  { value: 'de', label: LANGUAGE_NAMES.de },
                ].map(function (option) {
                  return m(
                    'option',
                    { value: option.value, selected: language_choice === option.value },
                    option.label
                  );
                })
              )
            ),
            t('settings.language.hint', { name: LANGUAGE_NAMES[detected_language] }),
            'setting-language'
          ),
          m(
            'div.settings-row.presets-row',
            m(
              'div.presets',
              preset_buttons()
            )
          ),
          settings_row(
            t('settings.secondsPerStep'),
            [
              m('input', {
                type: 'range',
                id: 'setting-seconds-per-step',
                min: 1,
                max: 20,
                step: 1,
                value: settings.secondsPerStep,
                oninput: function (e) {
                  update_setting('secondsPerStep', parseInt(e.target.value));
                },
              }),
              m('output.settings-value', t('settings.secondsShort', { value: settings.secondsPerStep })),
            ],
            undefined,
            'setting-seconds-per-step'
          ),
          settings_row(
            t('settings.steps'),
            [
              m('input', {
                type: 'range',
                id: 'setting-steps',
                min: 3,
                max: 10,
                step: 1,
                value: settings.steps,
                oninput: function (e) {
                  update_setting('steps', parseInt(e.target.value));
                },
              }),
              m('output.settings-value', settings.steps + ''),
            ],
            t('settings.steps.hint', { seconds: settings.secondsPerStep * settings.steps }),
            'setting-steps'
          ),
          settings_row(
            t('settings.startCoarseness'),
            settings_seg(
              settings.startCoarseness,
              [
                { label: t('settings.coarseness.fine'), value: 'fine' },
                { label: t('settings.coarseness.medium'), value: 'medium' },
                { label: t('settings.coarseness.coarse'), value: 'coarse' },
              ],
              function (value) {
                update_setting('startCoarseness', value);
              }
            )
          ),
          settings_row(
            t('settings.countdown'),
            settings_seg(
              settings.countdown,
              [
                { label: t('settings.off'), value: 0 },
                { label: t('settings.secondsShort', { value: 3 }), value: 3 },
                { label: t('settings.secondsShort', { value: 5 }), value: 5 },
              ],
              function (value) {
                update_setting('countdown', value);
              }
            )
          ),
          settings_row(
            t('settings.imageOrder'),
            m(
              'button.toggle',
              {
                'aria-pressed': settings.randomOrder ? 'true' : 'false',
                onclick: function () {
                  update_setting('randomOrder', !settings.randomOrder);
                },
              },
              m('span.toggle-track', m('span.toggle-thumb')),
              m(
                'span.toggle-text',
                settings.randomOrder ? t('settings.order.random') : t('settings.order.inOrder')
              )
            )
          ),
        ),
        m(
          'div.settings-foot',
          m(
            'button.settings-cancel',
            { class: 'clickable mdi mdi-close', onclick: close_settings },
            t('settings.cancel')
          ),
          m('span.settings-note', t('settings.note')),
          m(
            'button.settings-save',
            { class: 'clickable mdi mdi-check', onclick: close_settings },
            t('settings.save')
          )
        )
      )
    );
  }

  function settings_button() {
    return m('button.settings-open', {
      class: 'clickable mdi mdi-settings',
      'aria-label': t('settings.open'),
      title: t('settings.open'),
      onclick: function (event) {
        event.stopPropagation();
        open_settings();
      },
    });
  }

  return {
    view: function () {
      return m(
        'div#Home',
        m('canvas.animated-background', {
          oncreate: function (vnode) {
            background.animate(vnode.dom, 20, true);
          },
        }),
        m(
          'div.title-wrapper',
          m('div.title', 'Pixel Quiz'),
          !loading
            ? !loaded
              ? [
                  m('input', {
                    type: 'file',
                    name: 'images',
                    multiple: true,
                    accept: '.jpg,.jpeg,.png',
                    oncreate: function (vnode) {
                      file_select = vnode.dom;
                    },
                    onchange: function () {
                      selected_images = Array.from(file_select.files);
                      if (selected_images.length) {
                        disabled = true;
                        m.redraw();
                        if (selected_images.length < 5) {
                          alert(t('home.error.tooFew'));
                          disabled = false;
                          m.redraw();
                        } else {
                          start_game();
                        }
                      } else {
                        alert(t('home.error.none'));
                      }
                    },
                  }),
                  m('button.load-images', {
                    text: t('home.chooseImages'),
                    class: 'clickable mdi mdi-cursor-default',
                    disabled: disabled,
                    onclick: function () {
                      file_select.click();
                    },
                  }),
                ]
              : [
                  m('button.start', {
                    text: t('home.start'),
                    class: 'clickable click-next mdi mdi-arrow-right-bold',
                    onclick: function () {
                      started = true;
                      settings_open = false;
                      earned = 0;
                      timer_display = 100;
                      if (settings.randomOrder) {
                        shuffle_images(prepared_images);
                      }
                      window.location.href = '#!/game';
                    },
                  }),
                ]
            : [
                m(
                  'div.loading-images',
                  m('div.label', t('home.loading')),
                  m('div.progress-bar', {
                    style: 'width: ' + progress + '%;',
                  })
                ),
              ]
        ),
        settings_button(),
        settings_open ? settings_overlay() : undefined
      );
    },
  };
}

function Game() {
  if (!started) {
    window.location.href = '#!/home';
  } else {
    open_fullscreen();
  }

  // The card value trembles harder the closer the current step is to running out, so the moment it
  // drops reads as the timer's doing rather than as a random jump. The geometry is computed here
  // instead of in a CSS animation because custom properties used inside keyframes are not re-resolved
  // per frame in every engine.
  var shake_style = function () {
    if (paused || timer_tension <= 0.6) {
      return undefined;
    }
    var tension = (timer_tension - 0.6) / 0.4;
    var amplitude = tension * tension * 3.2;
    var now = Date.now();
    var x = Math.sin(now / 55) * amplitude;
    var y = Math.cos(now / 41) * amplitude * 0.6;
    var rotation = Math.sin(now / 93) * tension * 0.6;
    return (
      'transform: translate(' +
      x.toFixed(2) +
      'px, ' +
      y.toFixed(2) +
      'px) rotate(' +
      rotation.toFixed(3) +
      'deg);'
    );
  };

  // Replays the pop animation whenever the card value changes; the animation is restarted on the DOM
  // node because CSS only restarts it when the class is taken off and put back on.
  var value_hooks = {
    oncreate: function (vnode) {
      vnode.dom.dataset.generation = card_generation;
      vnode.dom.classList.add('is-popping');
    },
    onupdate: function (vnode) {
      if (vnode.dom.dataset.generation === String(card_generation)) {
        return;
      }
      vnode.dom.dataset.generation = card_generation;
      vnode.dom.classList.remove('is-popping');
      void vnode.dom.offsetWidth;
      vnode.dom.classList.add('is-popping');
    },
  };

  var earned_hooks = {
    onupdate: function (vnode) {
      if (vnode.dom.dataset.generation === String(earned_generation)) {
        return;
      }
      vnode.dom.dataset.generation = earned_generation;
      vnode.dom.classList.remove('is-popping');
      void vnode.dom.offsetWidth;
      vnode.dom.classList.add('is-popping');
    },
    oncreate: function (vnode) {
      vnode.dom.dataset.generation = earned_generation;
    },
  };

  return {
    oninit: function () {
      current_image = 0;
      reset_round_state();
      start_countdown();
    },
    view: function () {
      return started
        ? m(
            'div#Game',
            m(
              'div.timer',
              m('div.progress-bar', {
                style: 'left: ' + timer_display + '%;',
              })
            ),
            m(
              'div.card-counter',
              m('div.card-label', t('game.card.label')),
              m(
                'div.card-value-wrap',
                m(
                  'div.card-shake',
                  { style: shake_style() },
                  m('div.card-value', value_hooks, current_worth + ''),
                  card_ghost !== null ? m('div.card-ghost', card_ghost + '') : undefined
                )
              )
            ),
            m(
              'div.image',
              {
                class: 'clickable' + (!paused ? ' click-next' : ''),
                onclick: function () {
                  if (countdown_active) {
                    return;
                  }
                  pause_round();
                },
              },
              m('canvas', {
                oncreate: function (vnode) {
                  canvas = vnode.dom;
                  // The countdown runs while the canvas is being created, so show the average colour
                  // instead of the first reveal frame.
                  if (countdown_active) {
                    render_average();
                  } else {
                    render_image();
                  }
                },
                onload: function () {
                  if (resolved || current_worth === 0) {
                    this.classList.remove('pixelated');
                  } else {
                    this.classList.add('pixelated');
                  }
                },
              })
            ),
            countdown_active
              ? m(
                  'div.countdown',
                  m('span.countdown-number', countdown_value + '')
                )
              : undefined,
            m(
              'div.image-counter',
              m('span.chip-icon.mdi.mdi-image-multiple'),
              m('span.image-value', (current_image + 1) + ' / ' + prepared_images.length)
            ),
            m(
              'div.points-counter',
              m('span.chip-icon.mdi.mdi-star'),
              m('span.points-value', earned_hooks, earned + '')
            ),
            paused
              ? m(
                  'div.pause-screen',
                  resolved
                    ? m(
                        'div.title-wrapper',
                        m('div.title', t('game.pause.verdict')),
                        m('button.wrong', {
                          text: t('game.wrong'),
                          class: 'clickable click-prev mdi mdi-arrow-left-bold',
                          onclick: function () {
                            next_image();
                          },
                        }),
                        m('button.correct', {
                          text: t('game.correct'),
                          class: 'clickable click-next mdi mdi-arrow-right-bold',
                          onclick: function () {
                            earned += paused_worth;
                            earned_generation++;
                            next_image();
                          },
                        })
                      )
                    : paused_worth
                    ? m(
                        'div.title-wrapper',
                        m('div.title', t('game.pause.who')),
                        m('button.resolve', {
                          text: t('game.pause.reveal'),
                          class: 'clickable click-next mdi mdi-arrow-right-bold',
                          onclick: function () {
                            resolve_image();
                          },
                        })
                      )
                    : m(
                        'div.title-wrapper',
                        m('div.title', t('game.pause.noIdea')),
                        m('button.resolve', {
                          text: t('game.pause.next'),
                          class: 'clickable click-next mdi mdi-arrow-right-bold',
                          onclick: function () {
                            next_image();
                          },
                        })
                      )
                )
              : undefined
          )
        : undefined;
    },
  };
}

function GameOver() {
  if (!started) {
    window.location.href = '#!/home';
  } else {
    close_fullscreen();
  }
  return {
    view: function () {
      return started
        ? m(
            'div#GameOver',
            m('canvas.animated-background', {
              oncreate: function (vnode) {
                background.animate(vnode.dom, 20, true);
              },
            }),
            m(
              'div.pause-screen',
              m(
                'div.title-wrapper',
                m('div.title', t('gameover.title')),
                m(
                  'div.sub-title',
                  t('gameover.score', {
                    points: earned,
                    total: prepared_images.length * settings.steps,
                  })
                )
              )
            )
          )
        : undefined;
    },
  };
}

m.route(root, '/home', {
  '/home': Home,
  '/game': Game,
  '/gameover': GameOver,
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('service.min.js?v=2', {
      scope: '.',
    })
    .then(
      function (registration) {
        // console.log('ServiceWorker registration successful with scope: ', registration.scope);
      },
      function (err) {
        // console.log('ServiceWorker registration failed: ', err);
      }
    );
}
