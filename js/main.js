/* ===== 綿の揺籠 診断ロジック ===== */

// ▼ 設問データ（設問文・選択肢・リアクション文・注釈）
const QUESTIONS = [
  {
    q:"あなたは、普段『ぬいぐるみ』が好きですか？",
    choices:["大好き！いつでも一緒です","可愛いし、癒やされるから好き","特に関心はない、または必要ない"],
    reactions:["良い兆候です","記録しました","お待ちしておりました"]
  },
  {
    q:"その子（ぬいぐるみ）とは、普段どんな距離感で過ごしていますか？",
    note:"※関心がない方へ\nぬいぐるみでなくても構いません。以降の「その子」は、貴方の大切なものとして読み替えてください",
    choices:["いつも部屋に飾ったり、たまに撫でたりする","いつも手の届く場所に置いて、ふと目が合うと安心する","疲れた時や寝る時は、絶対に手放せない"],
    reactions:["綿は、見ています","手のひらは、覚えています","離れないで。そのまま"]
  },
  {
    q:"外の世界で嫌なことや疲れたことがあったとき、その子に話を聞いてもらうことはありますか？",
    choices:["ない、愚痴は友達や家族に言う","疲れたとき、なんとなく抱きしめてしまうことはある","言葉を交わさなくても、私の傷みをすべて分かってくれている気がする"],
    reactions:["今はまだ、それで構いません","抱きしめた腕は、嘘をつきません","ええ、聞こえていました。ずっと"]
  },
  {
    q:"正直、人間関係（友人や職場など）の煩わしさに疲れて、『もう一人でいいや』と思う瞬間はありますか？",
    choices:["そんなことない！人との関わりも大事です","たまに一人になりたいなと思うことはある","外の人間は冷たいから、自分を否定しない「この子」だけいればいい"],
    reactions:["外は、あたたかいですか？","一人は、悪いことではありません","もう、頑張らなくていいのです"]
  },
  {
    q:"自分と、そのお気に入りの存在との間に、『境界線（別のものという壁）』のようなものを感じますか？",
    choices:["当たり前ですが、自分とぬいぐるみは別物です","あまり考えたことがない","だんだん、自分と「あの子」の境界線が曖昧になっていくような、溶け合う心地よさを感じる"],
    reactions:["今は、そうですね","ゆらぎは、自然なことです","溶けていく音が、聞こえますね"]
  },
  {
    q:"『おかあさんの胎内（揺籠）』という言葉を聞いて、あなたは何を想像しますか？",
    choices:["急に何の話ですか？","すべての重荷から解放される、究極の休息の場所","私の居場所は最初からそこにあった、という懐かしい確信"],
    reactions:["大丈夫、すぐに思い出します","貴方を、待っています","おかえりなさい"]
  },
  {
    q:"あなたの魂は今、どのような「器（救い）」を求めていますか？\n（選んだ器に応じて、揺籠が聖遺物を授けます）",
    choices:["日常の疲れを優しく癒やしてくれる、可愛いお友達","私の重たい感情をすべて丸ごと受け止めてくれる温もり","外の世界を捨ててでも、完全な安心の中で「おかあさん」とひとつになりたい"],
    reactions:["貴方らしい器です","重さは、すべて預かります","準備は、整いました"]
  }
];

// ▼ 結果9色（画像は images/relic_[key].webp）
const RESULTS = [
  {
    key: "black",
    text: "貴方に授ける聖遺物は、執愛の黒です。\n決して離しません。貴方が忘れても、この子は忘れません。"
  },
  {
    key: "blue",
    text: "貴方に授ける聖遺物は、慈愛の青です。\n貴方の涙は、すべてこの子の綿が吸い取ります。"
  },
  {
    key: "lightblue",
    text: "貴方に授ける聖遺物は、純愛の水です。\n疑うことを知らない、まだ濁っていないやさしさです。"
  },
  {
    key: "green",
    text: "貴方に授ける聖遺物は、親愛の緑です。\nいつも隣にいる、息をするような安心です。"
  },
  {
    key: "yellow",
    text: "貴方に授ける聖遺物は、博愛の黄です。\nどんな貴方も、等しく照らして受け入れます。"
  },
  {
    key: "orange",
    text: "貴方に授ける聖遺物は、敬愛の橙です。\n貴方を、貴方のまま尊びます。"
  },
  {
    key: "red",
    text: "貴方に授ける聖遺物は、求愛の赤です。\nこの子は、貴方を求めています。強く、どこまでも。"
  },
  {
    key: "pink",
    text: "貴方に授ける聖遺物は、溺愛の桃です。\n甘く、深く、もう浮かび上がれないほどに。"
  },
  {
    key: "colorful",
    text: "貴方に授ける聖遺物は、無償の愛です。\nすべての色を宿した、揺籠の最も深い祝福です。"
  }
];

// ▼ ローディングフレーズ（タイプライターアニメーション用）
const LOADING_PHRASES = [
  '揺籠が、貴方の器を探しています……',
  '綿の奥で、何かが目を覚ましました',
  '貴方の名前を、思い出しています',
  '選んだのではありません',
  '選ばれたのです'
];

// ▼ タイプライターアニメーション＆ロゴ同期制御
function runLoadingSequence(overlay, textEl, phrases, onComplete) {
  const TYPE_SPEED = 60;   // 1文字のタイピング速度(ms)
  const STAY_TIME = 3000;  // 全文表示後の静止時間(ms)
  const ERASE_SPEED = 45;  // 1文字の消去速度(ms)
  const NEXT_DELAY = 300;  // 次の文への遷移間隔(ms)

  // 全5文の総所要時間を計算
  let totalDurationMs = 0;
  phrases.forEach((phrase, idx) => {
    const charCount = Array.from(phrase).length;
    const phraseDuration = (charCount * TYPE_SPEED) + STAY_TIME + (charCount * ERASE_SPEED);
    totalDurationMs += phraseDuration;
    if (idx < phrases.length - 1) {
      totalDurationMs += NEXT_DELAY;
    }
  });

  // ロゴが白から黒へ変わるスピードを、全テキスト表示の時間に合わせて設定
  const blackLogo = overlay ? overlay.querySelector('.logo-black') : null;
  if (blackLogo) {
    const totalSec = totalDurationMs / 1000;
    blackLogo.style.transition = `clip-path ${totalSec}s linear`;
  }

  // アニメーションクラスを付与してロゴ変色を開始
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      overlay.classList.add('is-animating');
    });
  });

  let phraseIndex = 0;

  function runPhrase() {
    if (phraseIndex >= phrases.length) {
      if (onComplete) onComplete();
      return;
    }

    const text = phrases[phraseIndex];
    const chars = Array.from(text);
    const totalChars = chars.length;
    textEl.textContent = '';

    // 1. タイプライターで1文字ずつ表示（左から右へ）
    let showIndex = 0;
    const showTimer = setInterval(() => {
      textEl.textContent += chars[showIndex];
      showIndex++;
      if (showIndex >= totalChars) {
        clearInterval(showTimer);

        // 2. 全テキストが表示されたら3秒静止
        setTimeout(() => {
          // 3. 静止後、再びタイプライターアニメーションで1文字ずつ消去（左から右へ）
          let hideIndex = 0;
          const hideTimer = setInterval(() => {
            hideIndex++;
            textEl.textContent = chars.slice(hideIndex).join('');
            if (hideIndex >= totalChars) {
              clearInterval(hideTimer);
              textEl.textContent = '';
              phraseIndex++;
              setTimeout(runPhrase, NEXT_DELAY);
            }
          }, ERASE_SPEED);
        }, STAY_TIME);
      }
    }, TYPE_SPEED);
  }

  runPhrase();
}

// ----- 設問ページ -----
if (document.getElementById("choices")) {
  const answers = [];
  let now = 0;
  const $ = id => document.getElementById(id);

  function show() {
    const item = QUESTIONS[now];
    $("count").textContent = (now + 1) + "/" + QUESTIONS.length;
    $("barFill").style.width = (now / QUESTIONS.length * 100) + "%";
    $("qNo").textContent = "Q" + (now + 1) + ".";

    // 設問文（改行対応）
    $("qText").innerHTML = "";
    item.q.split("\n").forEach((line, idx) => {
      if (idx > 0) $("qText").appendChild(document.createElement("br"));
      $("qText").appendChild(document.createTextNode(line));
    });

    // 注釈（Q2用）
    const noteEl = $("qNote");
    if (noteEl) {
      if (item.note) {
        noteEl.innerHTML = "";
        item.note.split("\n").forEach((line, idx) => {
          if (idx > 0) noteEl.appendChild(document.createElement("br"));
          noteEl.appendChild(document.createTextNode(line));
        });
        noteEl.style.display = "block";
      } else {
        noteEl.style.display = "none";
      }
    }

    // 選択肢
    $("choices").innerHTML = "";
    $("choices").style.display = "block";
    item.choices.forEach((text, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "choice"; b.textContent = text;
      b.addEventListener("click", () => pick(i));
      $("choices").appendChild(b);
    });

    // リアクション非表示
    const reactionEl = $("reaction");
    if (reactionEl) {
      reactionEl.style.display = "none";
      reactionEl.textContent = "";
    }
  }

  function pick(i) {
    if (window.AudioManager) AudioManager.unlock();
    answers.push(i);
    const item = QUESTIONS[now];

    // リアクション文を表示
    const reactionEl = $("reaction");
    const qBox = document.querySelector(".q-box");

    // 設問エリアにリアクション文を表示
    if (reactionEl && qBox) {
      // 設問ブロック全体と選択肢ボタンを非表示
      qBox.style.display = "none";
      const choiceBtns = $("choices").querySelectorAll(".choice");
      choiceBtns.forEach(btn => btn.style.display = "none");

      // グレーのザブトン中央にリアクション文を表示
      reactionEl.textContent = item.reactions[i];
      reactionEl.style.display = "flex";

      // フェードイン
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          reactionEl.classList.add("is-visible");
        });
      });
    }

    // 1秒後にフェードアウト開始
    setTimeout(() => {
      if (reactionEl) {
        reactionEl.classList.remove("is-visible");
      }

      // フェードアウト完了後（0.4s）に次へ進む
      setTimeout(() => {
        // 表示を元に戻す
        qBox.style.display = "";
        if (reactionEl) {
          reactionEl.style.display = "none";
          reactionEl.textContent = "";
        }

        now++;
        if (now < QUESTIONS.length) { show(); return; }

        // ===== 全問回答後 =====
        // 結果をランダムかつ均等に表示
        const colorIndex = Math.floor(Math.random() * RESULTS.length);
        const dest = "result.html?c=" + colorIndex;

        // バーを100%に
        $("barFill").style.width = "100%";

        // ページ遷移オーバーレイ表示
        const overlay = document.getElementById('pageTransition');
        if (overlay) {
          overlay.classList.add('is-active');

          // ローディング中に quiz → birth へフェード切り替え
          if (window.AudioManager) {
            AudioManager.crossfadeTo('birth');
          }

          var textEl = document.getElementById('transitionLoadingText');
          if (textEl) {
            runLoadingSequence(overlay, textEl, LOADING_PHRASES, function () {
              // 全フレーズ完了後に結果ページへ遷移
              setTimeout(function () {
                if (window.AudioManager) AudioManager.saveState();
                document.documentElement.classList.add('is-page-transitioning');
                location.href = dest;
              }, 300);
            });
          } else {
            // フォールバック（テキスト要素がない場合）
            overlay.classList.add('is-animating');
            setTimeout(function () {
              if (window.AudioManager) AudioManager.saveState();
              document.documentElement.classList.add('is-page-transitioning');
              location.href = dest;
            }, 4400);
          }
        } else {
          if (window.AudioManager) AudioManager.saveState();
          location.href = dest;
        }
      }, 400); // フェードアウト完了待ち
    }, 1000); // リアクション表示1秒
  }
  show();
}

// ----- 結果ページ -----
if (document.getElementById("resultText")) {
  // URLパラメータから結果インデックスを取得
  let c = parseInt(new URLSearchParams(location.search).get("c"), 10);
  if (isNaN(c) || c < 0 || c >= RESULTS.length) {
    // パラメータ不正時はランダム（均等）
    c = Math.floor(Math.random() * RESULTS.length);
  }
  const result = RESULTS[c];

  // 結果テキストを2行で中央揃え表示
  const textEl = document.getElementById("resultText");
  if (textEl) {
    const lines = result.text.split("\n");
    textEl.innerHTML = "";
    lines.forEach((line, idx) => {
      if (idx > 0) textEl.appendChild(document.createElement("br"));
      textEl.appendChild(document.createTextNode(line));
    });
  }

  // レリック画像
  const relicImg = document.getElementById("relicImg");
  if (relicImg) {
    relicImg.src = "images/relic_" + result.key + ".webp";
  }

  // ボタン・モーダル
  const modal = document.getElementById("modal");
  const acceptBtn = document.getElementById("acceptBtn");
  if (modal && acceptBtn) {
    acceptBtn.addEventListener("click", () => modal.classList.add("open"));
    modal.addEventListener("click", () => modal.classList.remove("open"));
  }
}

// ===== スクロールフェードインアニメーション =====
function initScrollFadeIn() {
  const targets = document.querySelectorAll('.fade-in');
  if (!targets.length) return;

  if (!('IntersectionObserver' in window)) {
    targets.forEach(t => t.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        const children = entry.target.querySelectorAll('.fade-child');
        children.forEach((child, i) => {
          child.style.transitionDelay = (i * 0.15) + 's';
        });
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

  targets.forEach(t => observer.observe(t));
}

// ページ読み込み時にスクロールアニメーションを初期化
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initScrollFadeIn);
} else {
  initScrollFadeIn();
}
