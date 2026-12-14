import * as T from 'three';
import { tau, texture } from './mesh.js';

function line(c, width, style) {
  c.lineWidth = width;
  c.strokeStyle = style;
  c.stroke();
}
function circle(c, r, width, style, from = 0, to = tau) {
  c.beginPath();
  c.arc(0, 0, r, from, to);
  line(c, width, style);
}
function rect(c, x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
}
function weather(c, size, height = size) {
  const pixels = c.getImageData(0, 0, size, height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const grit = (Math.random() - 0.5) * 12;
    data[i] += grit;
    data[i + 1] += grit;
    data[i + 2] += grit;
  }
  c.putImageData(pixels, 0, 0);
  for (let i = 0; i < 1500; i++)
    rect(
      c,
      Math.random() * size,
      Math.random() * height,
      Math.random() * 7,
      Math.random() * 2,
      Math.random() > 0.5 ? '#151d3938' : '#ffffff21'
    );
}
const floorMat = (map) => new T.MeshLambertMaterial({ map });
export function deckPaint(hub = false) {
  return floorMat(
    texture(hub ? 2048 : 1024, (c, s) => {
      c.save();
      c.translate(s / 2, s / 2);
      c.scale(s / 1024, s / 1024);
      rect(c, -512, -512, 1024, 1024, '#243048');
      for (let i = 0; i < 24; i++) {
        const arc = tau / 24;
        for (const [low, high, tint] of [
          [121, 253, '#485571'],
          [256, 394, '#59647b'],
          [399, 432, '#2e3b55'],
          [439, 499, '#b0b7bc'],
        ]) {
          c.beginPath();
          c.arc(0, 0, high, 0.003, arc - 0.003);
          c.arc(0, 0, low, arc - 0.003, 0.003, true);
          c.closePath();
          c.fillStyle = tint;
          c.fill();
          line(c, 2, '#19223b');
          circle(c, low + 3, 1.5, '#c7d8e855', 0.006, arc - 0.006);
          circle(c, high - 3, 2, '#1b24374d', 0.01, arc - 0.01);
          for (const y of [6, low * arc - 10]) rect(c, low + 7, y, 4, 4, '#17243c');
        }
        circle(c, 484, 9, i % 3 === 0 ? '#ff5922' : '#343e54', 0.014, arc - 0.014);
        circle(c, 382, 3, '#bfc9ce', 0.018, arc - 0.018);
        circle(c, 357, 2, '#2c364d', 0.005, arc - 0.005);
        circle(c, 269, 2, '#293249', 0.01, arc - 0.01);
        circle(c, 415, 22, '#1b263b', 0.025, arc - 0.025);
        for (let j = 0; j < 12; j++) {
          const a = 0.03 + j * 0.017;
          circle(c, 415, 17, '#485774', a, a + 0.007);
        }
        if (i % 3 === 0) {
          circle(c, 452, 17, '#25304b', 0.025, arc - 0.025);
          circle(c, 452, 6, '#adfbff', 0.04, arc - 0.04);
          circle(c, 368, 6, '#fc5c25', 0.04, arc - 0.04);
          circle(c, 151, 7, '#8e9cae', 0.02, arc - 0.02);
        }
        c.rotate(arc);
      }
      for (const [r, w, col] of [
        [113, 12, '#121b32'],
        [101, 4, '#93a2b7'],
        [88, 16, '#3f5069'],
        [74, 2, '#4e6178'],
      ])
        circle(c, r, w, col);
      for (let i = 0; i < 36; i++) {
        rect(c, -2, 83, 4, 10, '#202940');
        c.rotate(tau / 36);
      }
      c.beginPath();
      c.moveTo(-51, -35);
      c.lineTo(-23, -35);
      c.lineTo(0, 10);
      c.lineTo(23, -35);
      c.lineTo(51, -35);
      c.lineTo(7, 48);
      c.lineTo(-7, 48);
      c.closePath();
      c.fillStyle = '#ff5a20';
      c.fill();
      c.restore();
      weather(c, s);
    })
  );
}
export function bridgePaint() {
  return floorMat(
    texture(
      512,
      (c, s, h) => {
        rect(c, 0, 0, s, h, '#19243c');
        for (let i = 0; i < 5; i++) {
          const y = (i * h) / 5;
          rect(c, 68, y + 2, 376, h / 5 - 4, '#626c81');
          rect(c, 70, y + 4, 372, 2, '#a3afbf');
          for (const x of [76, 430]) {
            rect(c, x, y + 12, 6, 6, '#202a3e');
            rect(c, x, y + 130, 6, 6, '#202a3e');
          }
          rect(c, 174, y + 6, 164, h / 5 - 12, '#556078');
          rect(c, 174, y + 6, 164, 1, '#283651');
          rect(c, 174, y + 14, 164, 1, '#283651');
        }
        for (let side = 0; side < 2; side++) {
          rect(c, 2, 0, 16, h, '#d7e1da');
          rect(c, 51, 0, 10, h, '#ee592d');
          rect(c, 109, 0, 4, h, '#e1e4dc');
          rect(c, 114, 0, 6, h, '#34445a');
          for (let i = 0; i < 68; i++) rect(c, 19, i * 12, 28, 5, '#505973');
          for (let i = 0; i < 14; i++) rect(c, 90, i * 60, 10, 26, '#e1e4dc');
          c.translate(s, 0);
          c.scale(-1, 1);
        }
        weather(c, s, h);
      },
      768
    )
  );
}
export function padPaint() {
  return new T.MeshBasicMaterial({
    map: texture(512, (c) => {
      c.translate(256, 256);
      rect(c, -256, -256, 512, 512, '#07162b');
      for (const [r, w, col] of [
        [245, 16, '#a4b7ce'],
        [222, 7, '#17dfff'],
        [197, 25, '#143665'],
        [174, 3, '#43fbff'],
      ])
        circle(c, r, w, col);
      for (let i = 0; i < 24; i++) {
        rect(c, -12, 187, 24, 17, '#40faff');
        c.rotate(tau / 24);
      }
      c.shadowColor = '#12eaff';
      c.shadowBlur = 35;
      for (let i = 0; i < 3; i++) {
        const y = -86 + i * 71;
        c.beginPath();
        c.moveTo(-97, y + 40);
        c.lineTo(0, y);
        c.lineTo(97, y + 40);
        line(c, 27, '#91ffff');
      }
    }),
  });
}
