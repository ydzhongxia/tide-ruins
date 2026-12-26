// 单位试验场专用：在正式游戏脚本启动前把它的三个存档键改接到页内内存。
// 只在测试版单文件里注入；正式版不加载这份脚本，浏览器磁盘上的存档不会被打开或覆盖。
(() => {
  const lab = window.__TIDE_LAB__ = Object.assign(window.__TIDE_LAB__ || {}, { version: '1.0', isolated: false });
  try {
    const memory = new Map();
    const store = window.localStorage;
    const proto = window.Storage && window.Storage.prototype;
    if (!store || !proto) return;
    const getItem = proto.getItem;
    const setItem = proto.setItem;
    const removeItem = proto.removeItem;
    const isGameKey = key => String(key).startsWith('tideRuins.');
    const native = (fn, self, args) => Reflect.apply(fn, self, args);
    proto.getItem = function (key) {
      if (this === store && isGameKey(key)) return memory.has(String(key)) ? memory.get(String(key)) : null;
      return native(getItem, this, arguments);
    };
    proto.setItem = function (key, value) {
      if (this === store && isGameKey(key)) { memory.set(String(key), String(value)); return; }
      return native(setItem, this, arguments);
    };
    proto.removeItem = function (key) {
      if (this === store && isGameKey(key)) { memory.delete(String(key)); return; }
      return native(removeItem, this, arguments);
    };
    lab.isolated = true;
  } catch (_) {
    // 游戏自己的读写都包在 try/catch 里；这里即使被拒绝也仍能打开试验场。
  }
})();
