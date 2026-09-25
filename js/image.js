/* global DataView, Uint8Array, pica */
const Pica = require('./lib/pica.js');
const fs = require('fs');

var pica = new Pica();

var COMPRESSION_QUALITY = 75;

function stream_to_blob(stream, mimeType, cb) {
  if (typeof mimeType === 'function') {
    return stream_to_blob(stream, null, mimeType);
  }
  var chunks = [];
  stream
    .on('data', function(chunk) {
      chunks.push(chunk);
    })
    .on('end', function() {
      var blob = mimeType ? new Blob(chunks, { type: mimeType }) : new Blob(chunks);
      if (cb) {
        cb(null, blob);
      }
    })
    .on('error', function(err) {
      if (cb) {
        cb(err);
      }
    });
}

function get_orientation(original_file, cb) {
  var reader = new FileReader();
  reader.addEventListener('load', function(event) {
    var view = new DataView(event.target.result);
    if (view.getUint16(0, false) != 0xffd8) {
      return cb(-2, event.target.result);
    }
    var length = view.byteLength;
    var offset = 2;
    while (offset < length) {
      var marker = view.getUint16(offset, false);
      offset += 2;
      if (marker == 0xffe1) {
        if (view.getUint32((offset += 2), false) != 0x45786966) {
          return cb(-1);
        }
        var little = view.getUint16((offset += 6), false) == 0x4949;
        offset += view.getUint32(offset + 4, little);
        var tags = view.getUint16(offset, little);
        offset += 2;
        for (var i = 0; i < tags; i++) {
          if (view.getUint16(offset + i * 12, little) == 0x0112) {
            return cb(view.getUint16(offset + i * 12 + 8, little), event.target.result);
          }
        }
      } else if ((marker & 0xff00) != 0xff00) {
        break;
      } else {
        offset += view.getUint16(offset, false);
      }
    }
    return cb(-1, event.target.result);
  });
  reader.readAsArrayBuffer(original_file.slice(0, 64 * 1024));
}

function base64_to_file(dataURI, original_file) {
  var byteString, mimestring;
  if (dataURI.split(',')[0].indexOf('base64') !== -1) {
    byteString = atob(dataURI.split(',')[1]);
  } else {
    byteString = decodeURI(dataURI.split(',')[1]);
  }
  mimestring = dataURI
    .split(',')[0]
    .split(':')[1]
    .split(';')[0];
  var content = new Array();
  for (var i = 0; i < byteString.length; i++) {
    content[i] = byteString.charCodeAt(i);
  }
  var converted_file = new File([new Uint8Array(content)], original_file.name, {
    type: mimestring
  });
  var origProps = ['upload', 'status', 'previewElement', 'previewTemplate', 'accepted'];
  origProps.forEach(function(p) {
    converted_file[p] = original_file[p];
  });
  return converted_file;
}

function compress_image(original_file, orientation_flag, pixelization, max_pixelization, cb) {
  orientation_flag = orientation_flag || 1;
  var reader = new FileReader();
  reader.addEventListener('load', function(event1) {
    var source_image = new Image();
    source_image.src = event1.target.result;
    source_image.addEventListener('load', function(event2) {
      var width = event2.target.width;
      var height = event2.target.height;
      var source_canvas = document.createElement('canvas');
      source_canvas.width = width;
      source_canvas.height = height;
      var ctx = source_canvas.getContext('2d');
      if (orientation_flag > 4) {
        source_canvas.width = height;
        source_canvas.height = width;
      }
      var transform;
      switch (orientation_flag) {
        case 2:
          ctx.transform(-1, 0, 0, 1, width, 0);
          transform = [-1, 0, 0, 1, source_canvas.width, 0].join(', ');
          break;
        case 3:
          ctx.transform(-1, 0, 0, -1, width, height);
          transform = [-1, 0, 0, -1, source_canvas.width, source_canvas.height].join(', ');
          break;
        case 4:
          ctx.transform(1, 0, 0, -1, 0, height);
          transform = [1, 0, 0, -1, 0, source_canvas.height].join(', ');
          break;
        case 5:
          ctx.transform(0, 1, 1, 0, 0, 0);
          transform = [0, 1, 1, 0, 0, 0].join(', ');
          break;
        case 6:
          ctx.transform(0, 1, -1, 0, height, 0);
          transform = [0, 1, -1, 0, source_canvas.height, 0].join(', ');
          break;
        case 7:
          ctx.transform(0, -1, -1, 0, height, width);
          transform = [0, -1, -1, 0, source_canvas.height, source_canvas.width].join(', ');
          break;
        case 8:
          ctx.transform(0, -1, 1, 0, 0, width);
          transform = [0, -1, 1, 0, 0, source_canvas.width].join(', ');
          break;
        default:
          break;
      }
      ctx.drawImage(source_image, 0, 0, width, height);
      // var long_edge = width;
      // if (height > width) {
      //   long_edge = height;
      // }
      // var pixel_size = parseInt(long_edge / pixelization);
      var pixel_count = (max_pixelization / pixelization) * max_pixelization * 4;
      if (width > height) {
        height *= pixel_count / width;
        width = pixel_count;
      } else {
        width *= pixel_count / height;
        height = pixel_count;
      }
      var result_canvas = document.createElement('canvas');
      result_canvas.width = width;
      result_canvas.height = height;
      if (orientation_flag > 4) {
        result_canvas.width = height;
        result_canvas.height = width;
      }
      pica.resize(source_canvas, result_canvas).then(function() {
        var pixelized_image = result_canvas.toDataURL('image/png', 1);
        if (pixelization == max_pixelization) {
          var original_image = source_canvas.toDataURL('image/jpg', COMPRESSION_QUALITY / 100);
          if (cb) {
            cb(pixelized_image, original_image, source_canvas.width, source_canvas.height);
          }
        } else {
          cb(pixelized_image);
        }
      });
    });
  });
  reader.readAsDataURL(original_file);
}

function get_image_data(original_file, cb) {
  var reader = new FileReader();
  reader.addEventListener('load', function(event1) {
    var source_image = new Image();
    source_image.src = event1.target.result;
    source_image.addEventListener('load', function(event2) {
      var canvas = document.createElement('canvas');
      canvas.width = event2.target.width;
      canvas.height = event2.target.height;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(source_image, 0, 0, event2.target.width, event2.target.height);
      source_image = canvas.toDataURL('image/jpeg', 1);
      cb(source_image);
    });
  });
  reader.readAsDataURL(original_file);
}

function pixelize(image_path, pixelization, max_pixelization, cb) {
  stream_to_blob(fs.createReadStream(image_path), function(err, blob) {
    if (err) {
      throw err;
    } else {
      get_orientation(blob, function(orientation_flag) {
        compress_image(blob, orientation_flag, pixelization, max_pixelization, function(pixelized_image, original_image, width, height) {
          if (cb) {
            cb(pixelized_image, original_image, width, height);
          }
        });
      });
    }
  });
}

module.exports = {
  pixelize: pixelize
};
