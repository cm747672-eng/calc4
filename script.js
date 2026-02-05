// Simple scientific calculator
(() => {
  const screen = document.getElementById('screen');
  const history = document.getElementById('history');
  const angleToggle = document.getElementById('angleToggle');
  const buttons = document.querySelectorAll('.btn');

  let expr = '';

  function updateScreen() {
    screen.value = expr || '0';
  }

  function push(v) {
    expr += v;
    updateScreen();
  }

  function setExpr(v) {
    expr = v;
    updateScreen();
  }

  function clearAll() {
    expr = '';
    history.textContent = '';
    updateScreen();
  }

  function backspace() {
    expr = expr.slice(0, -1);
    updateScreen();
  }

  function toggleSign() {
    // try toggle sign of last number
    if (!expr) return;
    // find last number start
    const m = expr.match(/(-?\d+(\.\d+)?(e[-+]?\d+)?|\([^()]*\))$/i);
    if (!m) return;
    const token = m[0];
    const start = m.index;
    const toggled = `(${token})*-1`;
    expr = expr.slice(0, start) + toggled;
    updateScreen();
  }

  // factorial (integer only)
  function factorial(n) {
    n = Number(n);
    if (!Number.isFinite(n) || n < 0) return NaN;
    if (!Number.isInteger(n)) return gamma(n + 1); // approximate for non-integers
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }

  // Lanczos approximation for Gamma function for non-integer factorials
  function gamma(z) {
    const p = [
      676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059,
      12.507343278686905, -0.13857109526572012,
      9.9843695780195716e-6, 1.5056327351493116e-7
    ];
    if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
    z -= 1;
    let x = 0.99999999999980993;
    for (let i = 0; i < p.length; i++) x += p[i] / (z + i + 1);
    const t = z + p.length - 0.5;
    return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
  }

  // sanitize and convert user expression to JS expression
  function toJSExpression(input) {
    let s = String(input);

    // visual replacements
    s = s.replace(/×/g, '*').replace(/÷/g, '/').replace(/—/g, '-').replace(/–/g, '-');

    // replace percent: 50% -> (50/100)
    s = s.replace(/(\d+(\.\d+)?|\([^()]+\))%/g, '($1/100)');

    // replace power symbol ^ with **
    s = s.replace(/\^/g, '**');

    // function & constant mapping (use word boundaries)
    const fnMap = {
      'sin': 'SIN', 'cos': 'COS', 'tan': 'TAN',
      'asin': 'ASIN', 'acos': 'ACOS', 'atan': 'ATAN',
      'sqrt': 'Math.sqrt', 'abs': 'Math.abs', 'exp': 'Math.exp',
      'ln': 'Math.log', 'log': 'LOG10', // log -> base10
      'pi': 'Math.PI', 'π': 'Math.PI', 'e': 'Math.E'
    };

    // protect scientific notation like 1e3: temporarily replace e+/- in numbers with marker
    s = s.replace(/(\d+)e([+-]?\d+)/ig, (_, a, b) => `${a}__E__${b}`);

    // replace function names with JS equivalents
    for (const [k, v] of Object.entries(fnMap)) {
      const re = new RegExp('\\b' + k + '\\b', 'gi');
      s = s.replace(re, v);
    }

    // restore scientific notation
    s = s.replace(/(\d+)__E__([+-]?\d+)/ig, (_, a, b) => `${a}e${b}`);

    // Implement trig wrappers to support degrees toggle
    // We'll replace placeholders SIN/COS/TAN/ASIN/ACOS/ATAN with Math.* calls that convert degrees when needed
    const deg = angleToggle.checked; // Degrees if checked
    if (deg) {
      // degrees -> radians before trig
      s = s.replace(/SIN\s*\(/ig, 'Math.sin((Math.PI/180)*(');
      s = s.replace(/COS\s*\(/ig, 'Math.cos((Math.PI/180)*(');
      s = s.replace(/TAN\s*\(/ig, 'Math.tan((Math.PI/180)*(');
      // inverse trig: result in radians -> convert to degrees after
      s = s.replace(/ASIN\s*\(/ig, '(180/Math.PI)*Math.asin(');
      s = s.replace(/ACOS\s*\(/ig, '(180/Math.PI)*Math.acos(');
      s = s.replace(/ATAN\s*\(/ig, '(180/Math.PI)*Math.atan(');
    } else {
      s = s.replace(/SIN\s*\(/ig, 'Math.sin(');
      s = s.replace(/COS\s*\(/ig, 'Math.cos(');
      s = s.replace(/TAN\s*\(/ig, 'Math.tan(');
      s = s.replace(/ASIN\s*\(/ig, 'Math.asin(');
      s = s.replace(/ACOS\s*\(/ig, 'Math.acos(');
      s = s.replace(/ATAN\s*\(/ig, 'Math.atan(');
    }

    // log base10 polyfill
    s = s.replace(/LOG10\s*\(/ig, '(Math.log10?Math.log10(' + '');

    // handle factorial: replace occurrences of "expr!" with factorial(expr)
    // Repeat until no more matches (to handle chained results)
    const factRegex = /(\d+(\.\d+)?|\([^()]*\))!/g;
    while (factRegex.test(s)) {
      s = s.replace(factRegex, (m, g1) => `factorial(${g1})`);
    }

    // close the polyfill opening we inserted: for LOG10 we opened "(Math.log10?Math.log10(" -> need to close it and provide fallback
    // We'll provide fallback using Math.log(x)/Math.LN10 when Math.log10 isn't present
    // Replace occurrences of "(Math.log10?Math.log10(" followed by the actual inner expression until the matching ")"
    // For simplicity, convert any remaining "Math.log10?Math.log10(" substrings to "( (Math.log10)?Math.log10(" and later rely on closing parentheses from original expression.
    s = s.replace(/\(Math\.log10\?Math\.log10\(/g, '( (Math.log10)?Math.log10(');

    // As an easier approach: replace LOG10(...) pattern with (Math.log10?Math.log10(...) : Math.log(...)/Math.LN10)
    // Find occurrences of "LOG10(" and replace properly
    s = s.replace(/LOG10\s*\(/ig, '((typeof Math.log10 === "function")?Math.log10(');
    // Now need to append fallback closing after the matching closing parenthesis. For safety, add a balancing step:
    // We'll append " : Math.log(" before the inner ) and then ")/Math.LN10)" after. Simpler: add a small parser to balance parentheses.
    function replaceLOG10Balance(str) {
      const key = '((typeof Math.log10 === "function")?Math.log10(';
      let idx = str.indexOf(key);
      while (idx !== -1) {
        let start = idx + key.length - 1; // position of '(' starting inner
        let i = start;
        let depth = 1;
        while (i < str.length && depth > 0) {
          i++;
          if (str[i] === '(') depth++;
          else if (str[i] === ')') depth--;
        }
        const inner = str.slice(start + 1, i); // content
        const replacement = `((typeof Math.log10 === "function")?Math.log10(${inner}) : (Math.log(${inner})/Math.LN10))`;
        str = str.slice(0, idx) + replacement + str.slice(i + 1);
        idx = str.indexOf(key);
      }
      return str;
    }
    s = replaceLOG10Balance(s);

    // Replace "pi" occurrences left (if any remain)
    s = s.replace(/\bMath\.PI\b/ig, 'Math.PI');
    // ensure only allowed characters remain (digits, operators, parentheses, letters from Math/factorial/gamma)
    // We allow: numbers, white, + - * / % . , e E parentheses, a-z A-Z, underscore, Math, factorial, **, /, *
    const allowed = /^[0-9+\-*/().,%\s\*eE\w:;?<>=!^|&\[\]\{\}]+$/;
    // A more strict check would be to attempt evaluation and catch errors; we still keep a basic allowed check
    if (!allowed.test(s)) throw new Error('Invalid characters in expression');

    // finally replace repeated operator sequences like '--' -> '+'
    s = s.replace(/\-\-/g, '+');

    return s;
  }

  function evaluateExpression() {
    if (!expr) return;
    try {
      const jsExpr = toJSExpression(expr);

      // Provide factorial and gamma in scope safely by using Function
      const fn = new Function('factorial', 'gamma', `return ${jsExpr};`);
      const result = fn(factorial, gamma);

      history.textContent = expr + ' =';
      setExpr(String(result));
    } catch (err) {
      setExpr('Error');
      setTimeout(() => {
        setExpr('');
      }, 900);
      console.error('Evaluation error:', err);
    }
  }

  buttons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const v = btn.getAttribute('data-value');
      const action = btn.getAttribute('data-action');

      if (v && !action) {
        push(v);
        return;
      }

      switch (action) {
        case 'clear':
          clearAll();
          break;
        case 'back':
          backspace();
          break;
        case 'equals':
          evaluateExpression();
          break;
        case 'percent':
          push('%');
          break;
        case 'square':
          push('**2');
          break;
        case 'sqrt':
          push('sqrt(');
          break;
        case 'pow':
          push('^');
          break;
        case 'factorial':
          push('!');
          break;
        case 'pi':
          push('π');
          break;
        case 'ln':
          push('ln(');
          break;
        case 'log':
          push('log(');
          break;
        case 'exp':
          push('exp(');
          break;
        case 'abs':
          push('abs(');
          break;
        case 'neg':
          toggleSign();
          break;
        case 'pi2':
          // random number [0,1)
          setExpr(String(Math.random()));
          break;
        default:
          break;
      }
    });
  });

  // Keyboard support
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      evaluateExpression();
      e.preventDefault();
      return;
    }
    if (e.key === 'Backspace') {
      backspace();
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape') {
      clearAll();
      e.preventDefault();
      return;
    }
    // allowed keys: numbers, operators, parentheses, decimal point
    const allowedKeys = '0123456789+-*/().%^,!';
    if (allowedKeys.includes(e.key)) {
      push(e.key);
      e.preventDefault();
      return;
    }
    // letter keys for functions
    if (/^[a-zA-Z]$/.test(e.key)) {
      push(e.key);
      e.preventDefault();
      return;
    }
  });

  // initial display
  updateScreen();

})();