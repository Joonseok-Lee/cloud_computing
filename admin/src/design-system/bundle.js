/* @ds-bundle: {"format":4,"namespace":"Ilgi","components":[{"name":"Button"},{"name":"Switch"},{"name":"Badge"},{"name":"Stamp"},{"name":"Avatar"},{"name":"Icon"},{"name":"TabBar"},{"name":"ExchangeRow"},{"name":"SettingsRow"},{"name":"DiaryPage"},{"name":"ClipPair"},{"name":"StampCalendar"},{"name":"TextField"},{"name":"UserTable"},{"name":"NotificationPicker"},{"name":"EmptyState"},{"name":"ClipViewer"}]} */
(function () {
  'use strict';
  var R = window.React;
  var h = R.createElement;

  function cx() {
    var out = [];
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) out.push(arguments[i]);
    return out.join(' ');
  }
  function omit(p, keys) {
    var o = {};
    for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k) && keys.indexOf(k) < 0) o[k] = p[k];
    return o;
  }

  /* ---------- Icon ---------- */
  var BELL = [['path', { d: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z' }], ['path', { d: 'M10 20.5a2 2 0 0 0 4 0' }]];
  var ICONS = {
    diary: [['path', { d: 'M3 5.5c2.6-1.1 5.6-1 9 1 3.4-2 6.4-2.1 9-1V19c-2.6-1.1-5.6-1-9 1-3.4-2-6.4-2.1-9-1z' }], ['path', { d: 'M12 6.5V20' }]],
    calendar: [['rect', { x: 3.5, y: 5, width: 17, height: 15.5, rx: 3 }], ['path', { d: 'M3.5 10h17M8 3v4M16 3v4' }]],
    settings: [['path', { d: 'M4 7h9M17 7h3M4 17h3M11 17h9' }], ['circle', { cx: 15, cy: 7, r: 2 }], ['circle', { cx: 9, cy: 17, r: 2 }]],
    'chevron-right': [['path', { d: 'M9.5 6l6 6-6 6' }]],
    'chevron-left': [['path', { d: 'M14.5 6l-6 6 6 6' }]],
    play: [['path', { d: 'M8.5 6.2v11.6a.9.9 0 0 0 1.4.8l9.1-5.8a.9.9 0 0 0 0-1.6L9.9 5.4a.9.9 0 0 0-1.4.8z', fill: 'currentColor' }]],
    pause: [['rect', { x: 7, y: 5.5, width: 3.5, height: 13, rx: 1, fill: 'currentColor' }], ['rect', { x: 13.5, y: 5.5, width: 3.5, height: 13, rx: 1, fill: 'currentColor' }]],
    send: [['path', { d: 'M20.5 3.5L3.5 10.8l6.8 2.9 2.9 6.8z' }], ['path', { d: 'M20.5 3.5l-10.2 10.2' }]],
    bell: BELL,
    'bell-off': BELL.concat([['path', { d: 'M4 4l16 16' }]]),
    pen: [['path', { d: 'M4 20l1-4.2L15.6 5.2a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19z' }], ['path', { d: 'M13.5 7.3l3.2 3.2' }]],
    video: [['rect', { x: 3, y: 6, width: 13, height: 12, rx: 3 }], ['path', { d: 'M16 10.5l5-3v9l-5-3' }]],
    user: [['circle', { cx: 12, cy: 8.5, r: 3.75 }], ['path', { d: 'M4.75 20c1.4-3.4 4.1-5 7.25-5s5.85 1.6 7.25 5' }]],
    search: [['circle', { cx: 11, cy: 11, r: 6 }], ['path', { d: 'M20 20l-4.6-4.6' }]],
    check: [['path', { d: 'M5 12.5l4.5 4.5L19 7.5' }]],
    plus: [['path', { d: 'M12 5v14M5 12h14' }]],
    moon: [['path', { d: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z' }]],
    share: [['path', { d: 'M12 3.5v11M8 7.5l4-4 4 4' }], ['path', { d: 'M5.5 11.5v6.5a2.5 2.5 0 0 0 2.5 2.5h8a2.5 2.5 0 0 0 2.5-2.5v-6.5' }]],
    copy: [['rect', { x: 8.5, y: 8.5, width: 11.5, height: 11.5, rx: 2.5 }], ['path', { d: 'M15.5 8.5V6.5a2.5 2.5 0 0 0-2.5-2.5H6.5A2.5 2.5 0 0 0 4 6.5V13a2.5 2.5 0 0 0 2.5 2.5h2' }]],
    lock: [['rect', { x: 5, y: 10.5, width: 14, height: 10, rx: 2.5 }], ['path', { d: 'M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5' }]]
  };
  function Icon(p) {
    var size = p.size || 24;
    var parts = ICONS[p.name] || [];
    return h('svg', {
      className: cx('ig-icon', p.className),
      width: size, height: size, viewBox: '0 0 24 24',
      fill: 'none', stroke: 'currentColor', strokeWidth: p.strokeWidth || 1.75,
      strokeLinecap: 'round', strokeLinejoin: 'round',
      role: p.title ? 'img' : undefined,
      'aria-label': p.title || undefined,
      'aria-hidden': p.title ? undefined : true,
      focusable: 'false'
    }, parts.map(function (pt, i) { return h(pt[0], Object.assign({ key: i }, pt[1])); }));
  }
  Icon.names = Object.keys(ICONS);

  /* ---------- Button ---------- */
  function Button(p) {
    var variant = p.variant || 'primary';
    var size = p.size || 'md';
    var o = omit(p, ['variant', 'size', 'icon', 'block', 'className', 'children']);
    return h('button', Object.assign({ type: 'button' }, o, {
      className: cx('ig-btn', 'label', 'ig-btn--' + variant, 'ig-btn--' + size, p.block && 'ig-btn--block', p.className)
    }), p.icon ? h(Icon, { name: p.icon, size: size === 'sm' ? 18 : 20 }) : null, p.children);
  }

  /* ---------- Switch ---------- */
  function Switch(p) {
    var controlled = typeof p.checked === 'boolean';
    var st = R.useState(!!p.defaultChecked);
    var on = controlled ? p.checked : st[0];
    function toggle() {
      if (p.disabled) return;
      if (!controlled) st[1](!on);
      if (p.onChange) p.onChange(!on);
    }
    return h('button', {
      type: 'button', role: 'switch', 'aria-checked': on, 'aria-label': p.label,
      disabled: p.disabled, className: cx('ig-switch', on && 'ig-switch--on', p.className), onClick: toggle
    }, h('span', { className: 'ig-switch__track', 'aria-hidden': true }, h('span', { className: 'ig-switch__knob' })));
  }

  /* ---------- Badge ---------- */
  function Badge(p) {
    var tone = p.tone || 'neutral';
    return h('span', { className: cx('ig-badge', 'caption', 'ig-badge--' + tone, p.className) }, p.children);
  }

  /* ---------- Avatar ---------- */
  function Avatar(p) {
    var size = p.size || 'md';
    var name = p.name || '';
    var tone = p.tone || (name.charCodeAt(0) % 3 === 0 ? 'sun' : name.charCodeAt(0) % 3 === 1 ? 'leaf' : 'clay');
    var a11y = p.decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': p.label || name };
    return h('span', Object.assign({
      className: cx('ig-avatar', 'ig-avatar--' + size, 'ig-avatar--' + tone, p.ring && 'ig-avatar--ring', p.className)
    }, a11y), p.src ? h('img', { src: p.src, alt: '' }) : h('span', { 'aria-hidden': true }, name.slice(0, 1)));
  }

  /* ---------- TabBar ---------- */
  var DEFAULT_TABS = [
    { key: 'exchange', label: '교환', icon: 'diary' },
    { key: 'calendar', label: '달력', icon: 'calendar' },
    { key: 'settings', label: '설정', icon: 'settings' }
  ];
  function TabBar(p) {
    var items = p.items || DEFAULT_TABS;
    var st = R.useState(p.active || items[0].key);
    var active = p.onChange && p.active ? p.active : st[0];
    return h('nav', { className: cx('ig-tabbar', p.className), 'aria-label': '주요 탭' },
      items.map(function (it) {
        var on = it.key === active;
        return h('button', {
          key: it.key, type: 'button', className: cx('ig-tab', on && 'ig-tab--on'),
          'aria-current': on ? 'page' : undefined,
          onClick: function () { st[1](it.key); if (p.onChange) p.onChange(it.key); }
        },
          h('span', { className: 'ig-tab__icon' },
            h(Icon, { name: it.icon, size: 24 }),
            it.badge ? h('span', { className: 'ig-tab__dot', role: 'img', 'aria-label': '새 일기' }) : null),
          h('span', { className: 'tab' }, it.label));
      }));
  }

  /* ---------- ExchangeRow ---------- */
  var STATUS = {
    done: { tone: 'leaf', text: '교환 완료' }
  };
  function ExchangeRow(p) {
    var s = STATUS[p.status] || null;
    return h('button', { type: 'button', className: cx('ig-row', p.unread && 'ig-row--unread', p.className), onClick: p.onClick },
      h(Avatar, { name: p.name, src: p.avatar, ring: p.unread, size: 'md', decorative: true }),
      h('span', { className: 'ig-row__main' },
        h('span', { className: 'ig-row__top' },
          h('span', { className: 'ig-row__name label' }, p.name),
          h('span', { className: 'ig-row__time caption' }, p.time)),
        h('span', { className: 'ig-row__bottom' },
          h('span', { className: 'ig-row__preview body' }, p.preview),
          s ? h(Badge, { tone: s.tone }, s.text) : null)),
      p.unread ? h('span', { className: 'ig-row__unread', role: 'img', 'aria-label': '읽지 않은 일기' }) : null);
  }

  /* ---------- SettingsRow ---------- */
  function SettingsRow(p) {
    var control = p.control || 'chevron';
    var parts = [
      p.icon ? h('span', { key: 'i', className: 'ig-set__icon' }, h(Icon, { name: p.icon, size: 20 })) : null,
      h('span', { key: 'm', className: 'ig-set__main' },
        h('span', { className: 'ig-set__label body' }, p.label),
        p.description ? h('span', { className: 'ig-set__desc caption' }, p.description) : null)
    ];
    if (control === 'switch') {
      return h('div', { className: cx('ig-set', p.className) }, parts,
        h(Switch, { checked: p.checked, defaultChecked: p.defaultChecked, onChange: p.onChange, label: p.label, disabled: p.disabled }));
    }
    return h('button', { type: 'button', className: cx('ig-set', 'ig-set--link', p.className), onClick: p.onClick }, parts,
      p.value ? h('span', { className: 'ig-set__value body' }, p.value) : null,
      h(Icon, { name: 'chevron-right', size: 20, className: 'ig-set__chev' }));
  }

  /* ---------- DiaryPage ---------- */
  function DiaryPage(p) {
    var lines = p.lines || 17;
    var tx = R.useState(p.defaultValue != null ? p.defaultValue : (p.body || ''));
    var full = R.useState(false);
    function onChange(e) {
      var el = e.target;
      var v = el.value;
      if (v.length > tx[0].length && el.scrollHeight > el.clientHeight + 1) {
        full[1](true);
        return;
      }
      full[1](false);
      tx[1](v);
      if (p.onChange) p.onChange(v);
    }
    var bodyStyle = { '--ig-lines': lines };
    var body = p.editable
      ? h('textarea', {
          className: 'ig-diary__input', value: tx[0], onChange: onChange,
          placeholder: p.placeholder || '오늘 하루를 한 장에 적어 보세요.', 'aria-label': '일기 본문',
          rows: lines, spellCheck: false
        })
      : h('div', { className: 'ig-diary__text' }, p.body || (p.emptyText
          ? h('span', { className: 'ig-diary__empty' }, h('span', { className: 'body' }, p.emptyText))
          : ''));
    return h('article', { className: cx('ig-diary', p.editable && 'ig-diary--edit', p.className) },
      h('header', { className: 'ig-diary__head' },
        p.author ? h(Avatar, { name: p.author, size: 'sm', decorative: true }) : null,
        h('span', { className: 'ig-diary__meta' },
          p.author ? h('span', { className: 'ig-diary__author label' }, p.author) : null,
          h('span', { className: 'ig-diary__date caption' }, p.date))),
      p.title ? h('h2', { className: 'ig-diary__title diary-title' }, p.title) : null,
      h('div', { className: 'ig-diary__body diary-body', style: bodyStyle }, body),
      p.editable
        ? h('footer', { className: 'ig-diary__foot ig-diary__foot--full caption', 'aria-live': 'polite' },
            full[0] ? '한 장을 다 채웠어요' : '')
        : (p.footer ? h('footer', { className: 'ig-diary__foot caption' }, p.footer) : null));
  }

  /* ---------- ClipPair ---------- */
  // Each cell shows one time in its exact centre: the HH:mm the clip was shot or attached, or 00:00 dimmed when
  // there is no clip yet. My empty cell adds the 'record' chip right under the time. No strip, no play button:
  // a clip plays on its own (muted, looping) and opens full screen on tap.
  function go(href) {
    if (!href) return;
    var a = document.createElement('a');
    a.href = href; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
  }
  function ClipFrame(c) {
    var has = !c.empty && !!c.postedAt;
    var name = c.name || (c.who === 'me' ? '나' : '');
    var time = h('time', { className: cx('ig-clip__time', 'clip-time', !has && 'is-off'), dateTime: has ? c.postedAt : undefined }, has ? c.postedAt : '00:00');
    if (!has && c.who === 'me') {
      return h('button', {
        type: 'button', className: 'ig-clip ig-clip--empty ig-clip--record', 'aria-label': name + ', 아직 영상 없음, 눌러서 촬영',
        onClick: function () { if (c.onRecord) c.onRecord(); else go(c.recordHref); }
      }, h('span', { className: 'ig-clip__center' }, time,
          h('span', { className: 'ig-clip__chip label' }, c.recordLabel || '눌러서 촬영')));
    }
    if (!has) {
      return h('div', { className: 'ig-clip ig-clip--empty', role: 'img', 'aria-label': name + ', 아직 영상 없음' },
        h('span', { className: 'ig-clip__center' }, time));
    }
    return h('button', {
      type: 'button', className: cx('ig-clip', 'ig-clip--' + (c.who || 'partner')),
      'aria-label': name + ' ' + c.postedAt + ' 영상, 눌러서 전체 화면으로 보기',
      onClick: function () { if (c.onOpen) c.onOpen(); else go(c.openHref); }
    },
      c.src ? h('video', { src: c.src, poster: c.poster, autoPlay: true, muted: true, loop: true, playsInline: true }) : null,
      h('span', { className: 'ig-clip__center' }, time));
  }
  function ClipPair(p) {
    var clips = p.clips || [];
    return h('div', { className: cx('ig-clips', p.className) },
      clips.map(function (c, i) { return h(ClipFrame, Object.assign({ key: i }, c)); }));
  }

  /* ---------- ClipViewer ---------- */
  // Full-screen player. Order is partner → me. Drag down to close. Swipe sideways to the next clip in order;
  // swiping onto my empty slot opens the camera; pulling past either end only stretches and springs back hard.
  function agoLabel(postedAt, now) {
    var a = /^(\d{1,2}):\d{2}/.exec(postedAt || '');
    var b = /^(\d{1,2}):\d{2}/.exec(now || '');
    if (!a || !b) return '';
    var n = Number(b[1]) - Number(a[1]);
    if (n < 0) n += 24;
    return n >= 1 ? n + '시간' : '방금';
  }
  function ClipViewer(p) {
    var clips = p.clips || [];
    var ix = R.useState(typeof p.index === 'number' ? p.index : 0);
    var idx = ix[0];
    var dg = R.useState(null);
    var mode = R.useState('settle');
    var start = R.useRef(null);
    var root = R.useRef(null);
    function isEmpty(c) { return !c || c.empty || !c.postedAt; }
    function reachable(i) { var c = clips[i]; return !!c && (!isEmpty(c) || c.who === 'me'); }
    function record() { if (p.onRecord) p.onRecord(); else go(p.recordHref); }
    function close() {
      mode[1]('closing');
      dg[1]({ axis: 'y', dx: 0, dy: root.current ? root.current.offsetHeight : 844 });
      window.setTimeout(function () {
        if (p.onClose) p.onClose(); else go(p.closeHref);
        mode[1]('settle'); dg[1](null);
      }, 260);
    }
    function step(dir) {
      var t = idx + dir;
      if (!reachable(t)) { mode[1]('bounce'); dg[1]({ axis: 'x', dx: -dir * 36, dy: 0 }); window.setTimeout(function () { dg[1](null); }, 90); return; }
      if (isEmpty(clips[t])) { record(); return; }
      mode[1]('settle'); ix[1](t);
    }
    function down(e) {
      if (mode[0] === 'closing') return;
      start.current = { x: e.clientX, y: e.clientY, axis: null };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
    }
    function move(e) {
      var s = start.current;
      if (!s) return;
      var dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (!s.axis) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        s.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      }
      if (s.axis === 'x') {
        var t = idx + (dx < 0 ? 1 : -1);
        dg[1]({ axis: 'x', dx: reachable(t) ? dx : dx * 0.15, dy: 0 });
      } else {
        dg[1]({ axis: 'y', dx: 0, dy: Math.max(0, dy) });
      }
    }
    function up() {
      var s = start.current, d = dg[0];
      start.current = null;
      if (!s || !d) { dg[1](null); return; }
      var w = root.current ? root.current.offsetWidth : 390;
      if (d.axis === 'x') {
        var t = idx + (d.dx < 0 ? 1 : -1);
        if (reachable(t) && Math.abs(d.dx) > w * 0.2) {
          if (isEmpty(clips[t])) { mode[1]('settle'); dg[1](null); record(); return; }
          mode[1]('settle'); ix[1](t); dg[1](null); return;
        }
        mode[1](reachable(t) ? 'settle' : 'bounce'); dg[1](null); return;
      }
      if (d.dy > 140) { close(); return; }
      mode[1]('settle'); dg[1](null);
    }
    function key(e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    }
    var d = dg[0] || { dx: 0, dy: 0 };
    var live = !!dg[0] && !!start.current;
    var pull = Math.min(1, d.dy / 500);
    var cur = clips[idx] || {};
    var stageStyle = d.dy ? { transform: 'translate3d(0,' + d.dy + 'px,0) scale(' + (1 - pull * 0.2) + ')', borderRadius: 'var(--radius-lg)' } : undefined;
    return h('div', { ref: root, className: cx('ig-viewer', p.className) },
      h('div', {
        className: cx('ig-viewer__stage', live && 'is-dragging'), style: stageStyle, tabIndex: 0,
        role: 'region', 'aria-roledescription': '영상 보기',
        'aria-label': (cur.name || '') + ' 영상. 아래로 끌면 닫기, 옆으로 밀면 다음 영상',
        onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, onKeyDown: key
      },
        h('div', {
          className: cx('ig-viewer__track', !live && (mode[0] === 'bounce' ? 'is-bounce' : 'is-settle')),
          style: { transform: 'translate3d(calc(' + (-idx * 100) + '% + ' + d.dx + 'px), 0, 0)' }
        }, clips.map(function (c, i) {
          var empty = isEmpty(c);
          var body;
          if (empty) {
            body = h('span', { className: 'ig-clip__center' },
              h('time', { className: 'ig-clip__time clip-time is-off' }, '00:00'),
              c.who === 'me' ? h('span', { className: 'ig-clip__chip label' }, '눌러서 촬영') : null);
          } else if (c.src) {
            body = h('video', { src: c.src, poster: c.poster, autoPlay: i === idx, loop: true, playsInline: true });
          } else {
            body = h('span', { className: 'ig-viewer__ph caption' }, c.who === 'me' ? '내 영상' : (c.name || '') + ' 님의 영상');
          }
          return h('div', { key: i, className: cx('ig-viewer__page', 'ig-viewer__page--' + (c.who || 'partner'), empty && 'is-empty'), 'aria-hidden': i !== idx }, body);
        })),
        h('div', { className: 'ig-viewer__head' },
          h('span', { className: 'ig-viewer__bar', 'aria-hidden': true }, h('span', { key: idx })),
          h('div', { className: 'ig-viewer__who' },
            h(Avatar, { name: cur.name || '', src: cur.avatar, size: 'sm', decorative: true, className: 'ig-viewer__avatar' }),
            h('span', { className: 'label' }, cur.name),
            h('span', { className: 'caption ig-viewer__ago' }, agoLabel(cur.postedAt, p.now))))));
  }

  /* ---------- Stamp ---------- */
  function Stamp(p) {
    var state = p.state || 'none';
    var who = p.who || 'me';
    var said = state === 'both' ? '서로 교환' : state === 'one' ? (who === 'me' ? '나만 보냄' : '상대만 보냄') : '기록 없음';
    return h('button', {
      type: 'button',
      className: cx('ig-stamp', 'ig-stamp--' + state, state === 'one' && 'ig-stamp--' + who,
        p.today && 'ig-stamp--today', p.selected && 'ig-stamp--selected', p.muted && 'ig-stamp--muted', p.className),
      'aria-label': p.day + '일, ' + said + (p.today ? ', 오늘' : ''),
      'aria-pressed': p.selected ? true : undefined,
      disabled: p.disabled, onClick: p.onClick
    }, h('span', { className: 'ig-stamp__num label' }, p.day));
  }

  /* ---------- StampCalendar ---------- */
  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  function StampCalendar(p) {
    var year = p.year, month = p.month;
    var first = new Date(year, month - 1, 1).getDay();
    var daysIn = new Date(year, month, 0).getDate();
    var sel = R.useState(p.selected || null);
    var days = p.days || {};
    var cells = [];
    for (var b = 0; b < first; b++) cells.push(h('span', { key: 'b' + b, className: 'ig-cal__blank' }));
    function cell(d) {
      var v = days[d] || 'none';
      var state = v === 'both' ? 'both' : (v.indexOf('one') === 0 ? 'one' : 'none');
      var future = p.today && d > p.today;
      return h(Stamp, {
        key: d, day: d, state: state, who: v === 'one-partner' ? 'partner' : 'me',
        today: d === p.today, selected: sel[0] === d, muted: future, disabled: future,
        onClick: function () { sel[1](d); if (p.onSelect) p.onSelect(d); }
      });
    }
    for (var d = 1; d <= daysIn; d++) cells.push(cell(d));
    return h('section', { className: cx('ig-cal', p.className), 'aria-label': year + '년 ' + month + '월 교환 달력' },
      h('header', { className: 'ig-cal__head' },
        h('button', { type: 'button', className: 'ig-iconbtn', 'aria-label': '이전 달', onClick: p.onPrev }, h(Icon, { name: 'chevron-left', size: 22 })),
        h('h2', { className: 'ig-cal__title diary-title' }, year + '년 ' + month + '월'),
        h('button', { type: 'button', className: 'ig-iconbtn', 'aria-label': '다음 달', onClick: p.onNext }, h(Icon, { name: 'chevron-right', size: 22 }))),
      h('div', { className: 'ig-cal__week caption', 'aria-hidden': true }, WEEK.map(function (w) { return h('span', { key: w }, w); })),
      h('div', { className: 'ig-cal__grid' }, cells),
      p.legend === false ? null : h('div', { className: 'ig-cal__legend caption' },
        h('span', null, h('i', { className: 'ig-cal__key ig-cal__key--both' }), '서로 교환'),
        h('span', null, h('i', { className: 'ig-cal__key ig-cal__key--one' }), '한 명만'),
        h('span', null, h('i', { className: 'ig-cal__key ig-cal__key--none' }), '없음')));
  }

  /* ---------- TextField ---------- */
  function TextField(p) {
    var auto = R.useId();
    var id = p.id || auto;
    var o = omit(p, ['label', 'hint', 'error', 'multiline', 'mono', 'className', 'id']);
    var described = p.hint || p.error ? id + '-hint' : undefined;
    var field = h(p.multiline ? 'textarea' : 'input', Object.assign({
      id: id, className: cx('ig-field__input', 'body', p.mono && 'ig-field__input--mono'),
      'aria-describedby': described, 'aria-invalid': p.error ? true : undefined
    }, o));
    return h('div', { className: cx('ig-field', p.error && 'ig-field--error', p.className) },
      p.label ? h('label', { className: 'ig-field__label label', htmlFor: id }, p.label) : null,
      field,
      p.error || p.hint ? h('p', { id: described, className: 'ig-field__hint caption' }, p.error || p.hint) : null);
  }

  /* ---------- UserTable ---------- */
  function UserTable(p) {
    var users = p.users || [];
    var heads = ['사용자', 'ID', '교환 상대', '마지막 일기', '역할', ''];
    return h('div', { className: cx('ig-table-wrap', p.className) },
      h('table', { className: 'ig-table' },
        h('thead', null, h('tr', null, heads.map(function (t, i) {
          return h('th', { key: i, scope: 'col', className: 'caption' }, i === heads.length - 1 ? h('span', { className: 'ig-sr' }, '작업') : t);
        }))),
        h('tbody', null, users.map(function (u) {
          return h('tr', { key: u.id, className: u.id === p.selected ? 'is-selected' : undefined },
            h('td', null, h('span', { className: 'ig-table__user label' }, h(Avatar, { name: u.name, size: 'sm', decorative: true }), u.name)),
            h('td', { className: 'ig-table__muted mono' }, u.id),
            h('td', { className: 'body' }, u.partners + '명'),
            h('td', { className: 'ig-table__muted body' }, u.lastDiary),
            h('td', null, u.role === 'admin' ? h(Badge, { tone: 'clay' }, '관리자') : h(Badge, null, '사용자')),
            h('td', { className: 'ig-table__action' },
              h(Button, { variant: 'secondary', size: 'sm', onClick: p.onSend ? function () { p.onSend(u); } : undefined }, '일기 보내기')));
        }))));
  }

  /* ---------- NotificationPicker ---------- */
  function NotificationPicker(p) {
    var sender = p.sender || '관리자';
    var st = R.useState(p.defaultValue || 'default');
    var v = p.value || st[0];
    var tx = R.useState(p.defaultText || '');
    var group = R.useId();
    var defaultText = sender + ' 님의 일기가 도착했어요';
    var options = [
      { key: 'none', title: '알림 없이 전달', desc: '받은 사람의 교환 목록에만 조용히 나타나요.' },
      { key: 'default', title: '기본 알림', desc: '“' + defaultText + '”' },
      { key: 'custom', title: '직접 작성', desc: '이번 한 번만 알림 문구를 바꿔요.' }
    ];
    var message = v === 'none' ? null : (v === 'custom' ? (tx[0] || '알림 문구를 입력하세요') : defaultText);
    return h('fieldset', { className: cx('ig-noti', p.className) },
      h('legend', { className: 'ig-noti__legend label' }, p.legend || '받는 사람에게 보낼 알림'),
      options.map(function (o) {
        var on = v === o.key;
        return h('label', { key: o.key, className: cx('ig-noti__opt', on && 'is-on') },
          h('input', {
            type: 'radio', name: group, value: o.key, checked: on, className: 'ig-noti__radio',
            onChange: function () { st[1](o.key); if (p.onChange) p.onChange(o.key); }
          }),
          h('span', { className: 'ig-noti__text' },
            h('span', { className: 'label' }, o.title),
            h('span', { className: 'ig-noti__desc caption' }, o.desc)));
      }),
      v === 'custom' ? h(TextField, {
        label: '알림 문구', value: tx[0], maxLength: 60, placeholder: '예: 오늘 일기 하나 두고 갈게요',
        onChange: function (e) { tx[1](e.target.value); if (p.onTextChange) p.onTextChange(e.target.value); },
        hint: tx[0].length + ' / 60자'
      }) : null,
      h('div', { className: 'ig-noti__preview', 'aria-live': 'polite' },
        message
          ? [h('span', { key: 'a', className: 'ig-noti__app caption' }, '일기 교환 · 지금'),
             h('span', { key: 'b', className: 'ig-noti__msg body' }, message)]
          : h('span', { className: 'ig-noti__app caption' }, '알림이 가지 않아요')));
  }

  /* ---------- EmptyState ---------- */
  // One line saying what will be here, one optional line of value, one action.
  function EmptyState(p) {
    var variant = p.actionVariant || 'primary';
    var action = null;
    if (p.actionLabel) {
      var inner = [p.actionIcon ? h(Icon, { key: 'i', name: p.actionIcon, size: 20 }) : null, h('span', { key: 't' }, p.actionLabel)];
      action = p.actionHref
        ? h('a', { href: p.actionHref, className: cx('ig-btn', 'label', 'ig-btn--' + variant, 'ig-btn--md') }, inner)
        : h('button', { type: 'button', onClick: p.onAction, className: cx('ig-btn', 'label', 'ig-btn--' + variant, 'ig-btn--md') }, inner);
    }
    return h('div', { className: cx('ig-empty', p.compact && 'ig-empty--compact', p.className) },
      p.icon ? h('span', { className: 'ig-empty__icon', 'aria-hidden': true }, h(Icon, { name: p.icon, size: 28 })) : null,
      h('p', { className: 'ig-empty__title title' }, p.title),
      p.description ? h('p', { className: 'ig-empty__desc body' }, p.description) : null,
      action ? h('div', { className: 'ig-empty__action' }, action) : null);
  }

  var api = {
    Button: Button, Switch: Switch, Badge: Badge, Stamp: Stamp, Avatar: Avatar, Icon: Icon,
    TabBar: TabBar, ExchangeRow: ExchangeRow, SettingsRow: SettingsRow,
    DiaryPage: DiaryPage, ClipPair: ClipPair, StampCalendar: StampCalendar, TextField: TextField,
    UserTable: UserTable, NotificationPicker: NotificationPicker, EmptyState: EmptyState, ClipViewer: ClipViewer
  };
  window.Ilgi = window.Ilgi || {};
  Object.assign(window.Ilgi, api);
})();
