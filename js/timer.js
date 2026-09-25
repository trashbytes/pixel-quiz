function animate(canvas, time) {
  var size = 46;
  var width = 4;
  canvas.width = size;
  canvas.height = size;
  var ctx = canvas.getContext('2d');
  var deg = 0;
  time = time || 10;
  var radian = 0;

  ctx.beginPath();
  ctx.arc(size / 2, size / 2, (size / 2) - width, 0, Math.PI * 2, false);
  ctx.lineWidth = width;
  ctx.strokeStyle = '#4d4d4d';
  ctx.stroke();

  var animInterval = setInterval(function() {
    animStart();
  }, 31.25);

  var toRadian = function(deg) {
    return deg * (Math.PI / 180);
  };

  var animStart = function() {
    deg += 1.125;
    radian = toRadian(deg);

    ctx.beginPath();
    ctx.arc(size / 2, size / 2, (size / 2) - width, 0, radian, false);
    ctx.lineWidth = width;
    ctx.strokeStyle = '#00a9ff';
    ctx.stroke();
  };

  var finishTime = function() {
    alert('Finish Time, Enjoy!!');
  };
}

module.exports = {
  animate: animate
};
