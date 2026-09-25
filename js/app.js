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

window.onkeydown = function (press) {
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

var interval = 5;

var steps = 5;

var points = 0;

var canvas;

var current_image = 0;
var current_worth = steps;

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

function prepare_images() {
  loading = true;
  selected_images.forEach(function (image) {
    reducer.toCanvas(image, { max: 1024 }).then(function (canvas) {
      prepared_images.push(canvas);
      progress = parseInt((prepared_images.length / selected_images.length) * 100);
      if (prepared_images.length === selected_images.length) {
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
      canvas.width = image.width / current_worth / steps / 1.75;
      canvas.height = image.height / current_worth / steps / 1.75;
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
    return interval * 1000;
  }
  timer = interval * 1000;
}

function next_pixelization() {
  if (current_worth > 0) {
    current_worth--;
    points--;
    render_image();
  }
}

function next_image() {
  if (current_image < selected_images.length - 1) {
    open_fullscreen();
    current_image++;
    current_worth = steps;
    resolved = false;
    paused = false;
    render_image();
    start_game_loop();
  } else {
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

function Home() {
  close_fullscreen();
  var file_select;
  var disabled = false;

  function start_game() {
    points = selected_images.length * steps;
    prepare_images();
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
                          alert('Bitte wähle mindestens 5 Bilder.');
                          disabled = false;
                          m.redraw();
                        } else {
                          start_game();
                        }
                      } else {
                        alert('Bitte wähle 5 oder mehr Bilder.');
                      }
                    },
                  }),
                  m('button.load-images', {
                    text: 'Bilder auswählen',
                    class: 'clickable mdi mdi-cursor-default',
                    disabled: disabled,
                    onclick: function () {
                      file_select.click();
                    },
                  }),
                ]
              : m('button.start', {
                  text: 'Spiel starten',
                  class: 'clickable click-next mdi mdi-arrow-right-bold',
                  onclick: function () {
                    started = true;
                    window.location.href = '#!/game';
                  },
                })
            : m(
                'div.loading-images',
                m('div.label', 'Bilder werden geladen ...'),
                m('div.progress-bar', {
                  style: 'width: ' + progress + '%;',
                })
              )
        )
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
      start_game_loop();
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
                  stop_game_loop();
                  paused = true;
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
            m('div.image-counter', (current_image + 1) + ' / ' + selected_images.length),
            m('div.points-counter', points + ' Punkte'),
            paused
              ? m(
                  'div.pause-screen',
                  resolved
                    ? m(
                        'div.title-wrapper',
                        m('div.title', 'Richtig geraten?'),
                        m('button.wrong', {
                          text: 'FALSCH',
                          class: 'clickable click-prev mdi mdi-arrow-left-bold',
                          onclick: function () {
                            points -= current_worth;
                            next_image();
                          },
                        }),
                        m('button.correct', {
                          text: 'RICHTIG',
                          class: 'clickable click-next mdi mdi-arrow-right-bold',
                          onclick: function () {
                            next_image();
                          },
                        })
                      )
                    : current_worth
                    ? m(
                        'div.title-wrapper',
                        m('div.title', 'Na, wer ist es?'),
                        m('button.resolve', {
                          text: 'Bild auflösen',
                          class: 'clickable click-next mdi mdi-arrow-right-bold',
                          onclick: function () {
                            resolve_image();
                          },
                        })
                      )
                    : m(
                        'div.title-wrapper',
                        m('div.title', 'Das war wohl nichts ...'),
                        m('button.resolve', {
                          text: 'nächstes Bild',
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
                m('div.title', 'Glückwunsch!'),
                m('div.sub-title', points + ' von ' + selected_images.length * steps + ' Punkte!')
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
