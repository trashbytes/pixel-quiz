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
  wrongPenalty: 'rest',
  timeLimit: 0,
};

var COARSENESS_FACTORS = {
  fine: 1.0,
  medium: 1.75,
  coarse: 3.0,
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
    wrongPenalty:
      source.wrongPenalty === 'rest' ||
      source.wrongPenalty === 'one' ||
      source.wrongPenalty === 'none'
        ? source.wrongPenalty
        : SETTINGS_DEFAULTS.wrongPenalty,
    timeLimit:
      source.timeLimit === 0 ||
      source.timeLimit === 30 ||
      source.timeLimit === 60 ||
      source.timeLimit === 120
        ? source.timeLimit
        : SETTINGS_DEFAULTS.timeLimit,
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

function is_preset(secondsPerStep, steps, startCoarseness) {
  return (
    settings.secondsPerStep === secondsPerStep &&
    settings.steps === steps &&
    settings.startCoarseness === startCoarseness
  );
}

function apply_preset(secondsPerStep, steps, startCoarseness) {
  settings.secondsPerStep = secondsPerStep;
  settings.steps = steps;
  settings.startCoarseness = startCoarseness;
  save_settings();
  m.redraw();
}

function preset_button(label, secondsPerStep, steps, startCoarseness) {
  return m(
    'button.preset',
    {
      'aria-pressed': is_preset(secondsPerStep, steps, startCoarseness) ? 'true' : 'false',
      onclick: function () {
        apply_preset(secondsPerStep, steps, startCoarseness);
      },
    },
    label
  );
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

var points = 0;

var canvas;

var current_image = 0;
var current_worth = settings.steps;
var paused_worth = 0;
var render_level = 0;
var image_elapsed = 0;

var selected_images = [];
var prepared_images = [];

var progress = 0;
var timer;
var timer_display = 100;

var paused = false;
var resolved = false;
var loading = false;
var loaded = false;
var started = false;
var processing = false;

var countdown_active = false;
var countdown_value = 0;
var countdown_loop;

function pixel_divisor(level) {
  var remaining = settings.steps - level;
  return remaining * remaining * COARSENESS_FACTORS[settings.startCoarseness];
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
    points--;
    render_level = settings.steps - current_worth;
    render_image();
  }
}

function reset_round_state() {
  current_worth = settings.steps;
  paused_worth = 0;
  render_level = 0;
  image_elapsed = 0;
  resolved = false;
  paused = false;
  timer_display = 100;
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
      image_elapsed += 4;
      timer_display = 100 - (timer / reset_timer(true)) * 100;
      if (settings.timeLimit > 0 && image_elapsed >= settings.timeLimit * 1000) {
        pause_round();
        return;
      }
      m.redraw();
      if (timer < 4) {
        reset_timer();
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
    countdown_loop = setInterval(function () {
      countdown_value--;
      if (countdown_value <= 0) {
        stop_countdown();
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

function wrong_penalty_points() {
  if (settings.wrongPenalty === 'one') {
    return 1;
  }
  if (settings.wrongPenalty === 'none') {
    return 0;
  }
  return paused_worth;
}

function Home() {
  close_fullscreen();
  var file_select;
  var disabled = false;

  function start_game() {
    points = selected_images.length * settings.steps;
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
          m('h2.settings-title', 'Settings'),
          m(
            'button.settings-close',
            {
              class: 'clickable mdi mdi-close',
              'aria-label': 'Close settings',
              onclick: close_settings,
            },
            'Close'
          )
        ),
        m(
          'div.settings-body',
          m(
            'div.settings-row.presets-row',
            m(
              'div.presets',
              preset_button('Relaxed', 8, 4, 'medium'),
              preset_button('Standard', 5, 5, 'medium'),
              preset_button('Brutal', 3, 7, 'coarse')
            )
          ),
          settings_row(
            'Time per step',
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
              m('output.settings-value', settings.secondsPerStep + ' s'),
            ],
            undefined,
            'setting-seconds-per-step'
          ),
          settings_row(
            'Reveal steps',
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
            '≈ ' + settings.secondsPerStep * settings.steps + ' s until the image is fully revealed',
            'setting-steps'
          ),
          settings_row(
            'Start coarseness',
            settings_seg(
              settings.startCoarseness,
              [
                { label: 'Fine', value: 'fine' },
                { label: 'Medium', value: 'medium' },
                { label: 'Coarse', value: 'coarse' },
              ],
              function (value) {
                update_setting('startCoarseness', value);
              }
            )
          ),
          settings_row(
            'Countdown before each image',
            settings_seg(
              settings.countdown,
              [
                { label: 'Off', value: 0 },
                { label: '3 s', value: 3 },
                { label: '5 s', value: 5 },
              ],
              function (value) {
                update_setting('countdown', value);
              }
            )
          ),
          settings_row(
            'Image order',
            m(
              'button.toggle',
              {
                'aria-pressed': settings.randomOrder ? 'true' : 'false',
                onclick: function () {
                  update_setting('randomOrder', !settings.randomOrder);
                },
              },
              m('span.toggle-track', m('span.toggle-thumb')),
              m('span.toggle-text', settings.randomOrder ? 'Random' : 'In order')
            )
          ),
          settings_row(
            'Points lost on a wrong guess',
            settings_seg(
              settings.wrongPenalty,
              [
                { label: 'All left', value: 'rest' },
                { label: '1', value: 'one' },
                { label: 'None', value: 'none' },
              ],
              function (value) {
                update_setting('wrongPenalty', value);
              }
            )
          ),
          settings_row(
            'Time limit per image',
            settings_seg(
              settings.timeLimit,
              [
                { label: 'Off', value: 0 },
                { label: '30 s', value: 30 },
                { label: '60 s', value: 60 },
                { label: '120 s', value: 120 },
              ],
              function (value) {
                update_setting('timeLimit', value);
              }
            )
          )
        ),
        m(
          'div.settings-foot',
          m('span.settings-note', 'Saved on this device.'),
          m(
            'button.settings-done',
            { class: 'clickable mdi mdi-check', onclick: close_settings },
            'Done'
          )
        )
      )
    );
  }

  function settings_button() {
    return m('button.settings-open', {
      class: 'clickable mdi mdi-settings',
      'aria-label': 'Settings',
      title: 'Settings',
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
                          alert('Please choose at least 5 images.');
                          disabled = false;
                          m.redraw();
                        } else {
                          start_game();
                        }
                      } else {
                        alert('Please choose 5 or more images.');
                      }
                    },
                  }),
                  m('button.load-images', {
                    text: 'Choose images',
                    class: 'clickable mdi mdi-cursor-default',
                    disabled: disabled,
                    onclick: function () {
                      file_select.click();
                    },
                  }),
                ]
              : [
                  m('button.start', {
                    text: 'Start game',
                    class: 'clickable click-next mdi mdi-arrow-right-bold',
                    onclick: function () {
                      started = true;
                      settings_open = false;
                      points = prepared_images.length * settings.steps;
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
                  m('div.label', 'Loading images ...'),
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
                  render_image();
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
            m('div.image-counter', (current_image + 1) + ' / ' + prepared_images.length),
            m('div.points-counter', points + ' points'),
            paused
              ? m(
                  'div.pause-screen',
                  resolved
                    ? m(
                        'div.title-wrapper',
                        m('div.title', 'Guessed it right?'),
                        m('button.wrong', {
                          text: 'WRONG',
                          class: 'clickable click-prev mdi mdi-arrow-left-bold',
                          onclick: function () {
                            points -= wrong_penalty_points();
                            next_image();
                          },
                        }),
                        m('button.correct', {
                          text: 'CORRECT',
                          class: 'clickable click-next mdi mdi-arrow-right-bold',
                          onclick: function () {
                            next_image();
                          },
                        })
                      )
                    : paused_worth
                    ? m(
                        'div.title-wrapper',
                        m('div.title', 'Who is it?'),
                        m('button.resolve', {
                          text: 'Reveal image',
                          class: 'clickable click-next mdi mdi-arrow-right-bold',
                          onclick: function () {
                            resolve_image();
                          },
                        })
                      )
                    : m(
                        'div.title-wrapper',
                        m('div.title', 'No idea ...'),
                        m('button.resolve', {
                          text: 'Next image',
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
                m('div.title', 'Congratulations!'),
                m('div.sub-title', points + ' of ' + prepared_images.length * settings.steps + ' points!')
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
