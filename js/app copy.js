/* global m, pica, image */

var root = document.body;

window.onkeydown = function (press) {
  console.log(press);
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
var exponent = 3;
var fidelity = 7;

var reducer = window.ImageBlobReduce();

var last_image = { width: 0, height: 0 };

reducer._create_blob = function (t) {
  return this.pica.toBlob(t.out_canvas, t.blob.type).then(function (e) {
    last_image = { preview: t.out_canvas.toDataURL(), width: t.out_canvas.width, height: t.out_canvas.height };
    return (t.out_blob = e), t;
  });
};

var loop;

var interval = 7.5;

var steps = 5;

var points = 0;

var image_element;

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

function prepare_images() {
  loading = true;
  selected_images.forEach(function (image) {
    reducer.toBlob(image, { max: 1280 }).then(function (blob) {
      prepared_images.push({
        blob: blob,
        preview: last_image.preview,
        width: last_image.width,
        height: last_image.height,
      });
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
  var aspect_ratio = window.innerHeight / window.innerWidth;
  if (!resolved && current_worth) {
    reducer
      .toCanvas(prepared_images[current_image].blob, {
        max: (fidelity / current_worth) * fidelity * exponent,
      })
      .then(function (canvas) {
        image_element.src = canvas.toDataURL();
      });
  } else {
    image_element.src = prepared_images[current_image].preview;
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
  }, 4);
}

function Home() {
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
          m('div.title', 'Pixelraten'),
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
                          alert('Du hast weniger als 5 Bilder ausgewählt. Damit lässt sich nicht spielen!');
                          disabled = false;
                          m.redraw();
                        } else {
                          start_game();
                        }
                      } else {
                        alert('Du hast keine Bilder ausgewählt.');
                      }
                    },
                  }),
                  m('button.load-images', {
                    text: 'Bilder auswählen',
                    class: 'clickable mdi mdi-cursor-default',
                    disabled: disabled,
                    onclick: function () {
                      console.log(file_select);
                      file_select.click();
                    },
                  }),
                ]
              : m('button.start', {
                  text: 'Spiel starten',
                  class: 'clickable click-next mdi mdi-arrow-right-bold',
                  onclick: function () {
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
  if (selected_images.length === 0) {
    window.location.href = '#!/home';
  }
  return {
    oninit: function () {
      start_game_loop();
    },
    view: function () {
      return m(
        'div#Game',
        m(
          'div.timer',
          m('div.progress-bar', {
            style: 'left: -' + timer_display + '%;',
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
          m('img', {
            src: '',
            oncreate: function (vnode) {
              image_element = vnode.dom;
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
        m('div.image-counter', 'Bild ' + (current_image + 1) + ' von ' + selected_images.length),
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
                    m('div.title', 'Oh je ...'),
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
      );
    },
  };
}

function GameOver() {
  return {
    view: function () {
      return m(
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
      );
    },
  };
}

m.route(root, '/home', {
  '/home': Home,
  '/game': Game,
  '/gameover': GameOver,
});
