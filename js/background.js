function animate(canvas, size, random) {
  var animationFrame;
  canvas.width = size;
  canvas.height = size;
  var $ = canvas.getContext('2d');

  var fps = 0.25;
  var fpsInterval, startTime, now, then, elapsed;

  function startAnimating() {
    fpsInterval = 1000 / fps;
    then = Date.now();
    startTime = then;
    animation();
  }

  var min = -92;
  var max = -32;

  var col = function(x, y, r, g, b) {
    $.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
    $.fillRect(x, y, 1, 1);
  };

  var R = function(x, y, t) {
    var base = Math.floor(192 + 64 * Math.cos((x * x - y * y) / 300 + t));
    var modifier = Math.floor(Math.random() * (max - min + 1)) + min;
    var modified = (base + modifier > 255 ? 255 : base + modifier) || 0;
    if (random) {
      return modified;
    }
    return base;
  };

  var G = function(x, y, t) {
    var base = Math.floor(192 + 64 * Math.sin((x * x * Math.cos(t / 4) + y * y * Math.sin(t / 3)) / 300));
    var modifier = Math.floor(Math.random() * (max - min + 1)) + min;
    var modified = (base + modifier > 255 ? 255 : base + modifier) || 0;
    if (random) {
      return modified;
    }
    return base;
  };

  var B = function(x, y, t) {
    var base = Math.floor(192 + 64 * Math.sin(5 * Math.sin(t / 9) + ((x - 100) * (x - 100) + (y - 100) * (y - 100)) / 1100));
    var modifier = Math.floor(Math.random() * (max - min + 1)) + min;
    var modified = (base + modifier > 255 ? 255 : base + modifier) || 0;
    if (random) {
      return modified;
    }
    return base;
  };

  var t = 0;

  function fill() {
    for (var x = 0; x <= size; x++) {
      for (var y = 0; y <= size; y++) {
        var r = R(x, y, t);
        var g = G(x, y, t);
        var b = B(x, y, t);
        if (Math.random() * 10 >= 5) {
          r = 255 - r / 4;
        }
        if (Math.random() * 10 >= 5) {
          g = 255 - g / 4;
        }
        if (Math.random() * 10 >= 5) {
          b = 255 - b / 4;
        }
        col(x, y, R(x, y, t), G(x, y, t), B(x, y, t));
      }
    }
    // t = t + 0.05;
  }

  function animation() {
    animationFrame = window.requestAnimationFrame(animation);
    now = Date.now();
    elapsed = now - then;
    if (elapsed > fpsInterval) {
      then = now - (elapsed % fpsInterval);
      fill();
    }
  }
  startAnimating();
  fill();
}

var background = {
  animate: animate
}