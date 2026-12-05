(function (root) {
  "use strict";
  const core = {
    stamp(t, separator = ",") {
      let n = Math.round(t * 1000),
        h = Math.floor(n / 3600000);
      n %= 3600000;
      let m = Math.floor(n / 60000);
      n %= 60000;
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(Math.floor(n / 1000)).padStart(2, "0")}${separator}${String(n % 1000).padStart(3, "0")}`;
    },
    subtitles(cues, format = "srt") {
      return (
        (format === "vtt" ? "WEBVTT\n\n" : "") +
        cues
          .map(
            (c, i) =>
              (format === "srt" ? `${i + 1}\n` : "") +
              `${this.stamp(c.start, format === "vtt" ? "." : ",")} --> ${this.stamp(c.end, format === "vtt" ? "." : ",")}\n${c.text}`,
          )
          .join("\n\n") +
        "\n"
      );
    },
    split(cue, position, time) {
      const left = cue.text.slice(0, position).trim(),
        right = cue.text.slice(position).trim();
      if (!left || !right) throw Error("请把文字光标放在句子中间");
      const exact =
        Number.isFinite(time) &&
        time > cue.start + 0.05 &&
        time < cue.end - 0.05;
      const mid =
        Math.round(
          (exact
            ? time
            : cue.start +
              ((cue.end - cue.start) * position) / cue.text.length) * 1000,
        ) / 1000;
      if (mid <= cue.start || mid >= cue.end) throw Error("字幕过短，不能切分");
      return {
        cues: [
          { start: cue.start, end: mid, text: left },
          { start: mid, end: cue.end, text: right },
        ],
        estimated: !exact,
      };
    },
    async zip(files) {
      const encoder = new TextEncoder(),
        locals = [],
        directory = [];
      let offset = 0;
      const crc = (bytes) => {
        let c = 0xffffffff;
        for (const b of bytes) {
          c ^= b;
          for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
        }
        return (c ^ 0xffffffff) >>> 0;
      };
      for (const [name, content] of Object.entries(files)) {
        const filename = encoder.encode(name),
          bytes = encoder.encode(content),
          sum = crc(bytes);
        const local = new Uint8Array(30 + filename.length),
          v = new DataView(local.buffer);
        v.setUint32(0, 0x04034b50, true);
        v.setUint16(4, 20, true);
        v.setUint16(6, 0x800, true);
        v.setUint32(14, sum, true);
        v.setUint32(18, bytes.length, true);
        v.setUint32(22, bytes.length, true);
        v.setUint16(26, filename.length, true);
        local.set(filename, 30);
        locals.push(local, bytes);
        const entry = new Uint8Array(46 + filename.length),
          d = new DataView(entry.buffer);
        d.setUint32(0, 0x02014b50, true);
        d.setUint16(4, 20, true);
        d.setUint16(6, 20, true);
        d.setUint16(8, 0x800, true);
        d.setUint32(16, sum, true);
        d.setUint32(20, bytes.length, true);
        d.setUint32(24, bytes.length, true);
        d.setUint16(28, filename.length, true);
        d.setUint32(42, offset, true);
        entry.set(filename, 46);
        directory.push(entry);
        offset += local.length + bytes.length;
      }
      const end = new Uint8Array(22),
        e = new DataView(end.buffer);
      e.setUint32(0, 0x06054b50, true);
      e.setUint16(8, directory.length, true);
      e.setUint16(10, directory.length, true);
      e.setUint32(
        12,
        directory.reduce((n, d) => n + d.length, 0),
        true,
      );
      e.setUint32(16, offset, true);
      return new Blob([...locals, ...directory, end], {
        type: "application/zip",
      });
    },
    pcmWav(channels, sampleRate = 16000) {
      const count = channels.length,
        frames = channels[0]?.length || 0;
      const buffer = new ArrayBuffer(44 + frames * count * 2),
        view = new DataView(buffer);
      const str = (at, s) => {
        for (let i = 0; i < s.length; i++)
          view.setUint8(at + i, s.charCodeAt(i));
      };
      str(0, "RIFF");
      view.setUint32(4, buffer.byteLength - 8, true);
      str(8, "WAVE");
      str(12, "fmt ");
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, count, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * count * 2, true);
      view.setUint16(32, count * 2, true);
      view.setUint16(34, 16, true);
      str(36, "data");
      view.setUint32(40, frames * count * 2, true);
      for (let i = 0; i < frames; i++)
        for (let ch = 0; ch < count; ch++) {
          const x = Math.max(-1, Math.min(1, channels[ch][i]));
          view.setInt16(
            44 + (i * count + ch) * 2,
            x < 0 ? x * 32768 : x * 32767,
            true,
          );
        }
      return new Blob([buffer], { type: "audio/wav" });
    },
  };
  if (typeof module === "object") module.exports = core;
  else root.DubbingCore = core;
})(globalThis);
