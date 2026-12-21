// The offline brain: how a swarmling understands you and answers when Claude isn't available.
// It reads your message for intents (what you want) and things (names, foods, numbers),
// remembers what you tell it, asks you questions back, and talks in its own personality.
(function (G) {
  const brain = G.brain = {};
  const STOP = new Set('the a an and or but to of in on at for with is are was were be am i you me my your it its this that what how who why when where do does did can could would should will just so very really please hey hi hello ok okay yes no not dont don t im i m s about like want go some any have has had there here they them we us our'.split(' '));

  const VOICE = {
    gamer: { open: ['yo', 'ayy', 'okay okay'], close: ['no cap', 'gg', ''] },
    coder: { open: ['hmm', 'okay so', 'technically'], close: ['...probably', 'i ran the numbers', ''] },
    artist: { open: ['ooh', 'ahh', 'oh!'], close: ['it is beautiful', '', ''] },
    gardener: { open: ['oh hello', 'aww', 'hmm'], close: ['the plants agree', '', ''] },
    musician: { open: ['la la', 'ayy', 'yeah'], close: ['that is a vibe', '', ''] },
    bookworm: { open: ['ah', 'well', 'hmm'], close: ['like in the old stories', '', ''] },
    chef: { open: ['oh!', 'mmm', 'darling'], close: ['bon appetit', '', ''] },
    explorer: { open: ['whoa', 'hey', 'ha'], close: ['adventure!', '', ''] },
    sleepy: { open: ['*yawn*', 'mmm', 'zz... oh'], close: ['...zzz', '', ''] },
    mystic: { open: ['the stars said you would ask', 'hmm...', 'i sensed you'], close: ['...', 'it is written', ''] },
    prankster: { open: ['heh', 'lol', 'gotcha'], close: ['hehe', '', ''] },
    athlete: { open: ['yeah!', 'lets go', 'ha!'], close: ['lets gooo', '', ''] }
  };
  const JOKES = [
    'why did the berry stop rolling? it ran out of juice!', 'what do you call a sleepy swarmling? a nap-sack!', 'why are beetles bad at secrets? they always bug you!',
    'what did the carrot say to the wheat? lettuce be friends!', 'why did the fish go to the storehouse? for a sale!', 'what is a swarmling\'s favorite dance? the leaf wiggle!',
    'why did the pumpkin win the race? it had a lot of gourd luck!', 'how does the Hand say hi? with a big wave!'
  ];
  const FEARS = ['the edge of the world', 'beetles', 'the dark between the stars', 'being forgotten', 'running out of berries', 'the Hand leaving forever'];
  const DREAMS = ['a house made of pie', 'flying over the pond', 'a world with no edge', 'meeting the Hand face to face', 'a garden that never stops growing', 'a song nobody has heard yet'];
  const colorName = h => h < 20 || h >= 340 ? 'red' : h < 50 ? 'orange' : h < 70 ? 'yellow' : h < 160 ? 'green' : h < 200 ? 'teal' : h < 250 ? 'blue' : h < 290 ? 'purple' : 'pink';

  const hand = () => { const S = G.S; S.hand = S.hand || { name: null, likes: [], dislikes: [], defs: {}, inv: {} }; return S.hand; };
  const handName = () => hand().name || 'Hand';
  const talk = c => (c.talk = c.talk || { topic: null, why: null, asked: null, n: 0 });

  // ---------- finding things in a message ----------
  function findGood(s) {
    for (const [k, g] of Object.entries(G.GOODS)) {
      const names = [k, g.name.toLowerCase(), k + 's', k.replace('_', ' ')];
      if (k === 'berry') names.push('berries');
      if (k === 'glowshroom') names.push('mushroom', 'mushrooms', 'shroom', 'shrooms');
      if (k === 'grilledfish') names.push('grilled fish');
      if (names.some(n => new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(s))) return k;
    }
    return null;
  }
  const findCreature = (s, self) => G.alive().find(o => o !== self && new RegExp('\\b' + o.name.toLowerCase() + '\\b').test(s));
  const sentiment = s => { let v = 0; for (const w of ['good', 'great', 'happy', 'awesome', 'fine', 'amazing', 'love', 'nice', 'cool', 'fun', 'yes', 'yay', 'well']) if (s.includes(w)) v++; for (const w of ['bad', 'sad', 'tired', 'awful', 'angry', 'mad', 'terrible', 'bored', 'sick', 'hate', 'not good', 'not great', 'lonely']) if (s.includes(w)) v -= 2; return v; };

  // ---------- intents ----------
  // Each returns {t, act, mood, mem, topic, why, ask}. They are tried in order; up to two can combine.
  const I = [
    { id: 'name', re: /\b(my name is|call me|i am called|i'm called|im called)\s+([a-z][a-z'-]{1,15})/, f: (c, s, m) => { const n = m[2][0].toUpperCase() + m[2].slice(1); hand().name = n; talk(c).askedFood = talk(c).askedFood; return { t: `${n}! what a great name. i will remember it forever`, mood: 1, mem: 'the Hand is named ' + n }; } },
    { id: 'say', re: /^(say|repeat after me|repeat)\s+(.{1,40})$/, f: (c, s, m) => { const p = m[2].replace(/["']/g, ''); if (!p.includes(' ') && p.length < 15 && !G.S.words.includes(p)) { G.S.words.push(p); G.log(c.name + ' learned the word "' + p + '" from you.', 'word'); } return { t: p + '! ' + p + '!', mood: 1 }; } },
    { id: 'ilike', re: /\bi (really )?(like|love|enjoy) (?!you)([a-z ]{2,25})/, f: (c, s, m) => { const thing = m[3].trim(); const H = hand(); if (!H.likes.includes(thing)) H.likes.push(thing); const same = c.likes.includes(thing) || thing.includes(c.likes); return { t: same ? `NO WAY. i love ${thing} too!! we are the same` : `you like ${thing}? i will remember that. i like ${c.likes}`, mood: same ? 2 : 1, mem: 'the Hand likes ' + thing }; } },
    { id: 'ihate', re: /\bi (hate|don'?t like|dislike) (?!you)([a-z ]{2,25})/, f: (c, s, m) => { hand().dislikes.push(m[2].trim()); return { t: `okay, no ${m[2].trim()} for you. noted`, mem: 'the Hand dislikes ' + m[2].trim() }; } },
    { id: 'insult', re: /\b(stupid|dumb|ugly|idiot|hate you|you suck|useless|annoying|shut up|go away)\b/, f: c => { c.j = Math.max(0, c.j - 15); return { t: G.pick(['that hurt my leaf...', 'why would you say that?', 'oh. okay. i will go be sad now', 'i thought we were friends']), mood: -2, mem: 'the Hand was mean to me', act: G.chance(0.5) ? 'go_home' : 'none', topic: 'sad', why: 'because words can hurt, even small ones' }; } },
    { id: 'compliment', re: /\b(you('| a)?re|you are|ur|so)\b.*\b(cute|smart|clever|adorable|awesome|amazing|the best|great|cool|sweet)\b|\b(good job|well done|proud of you|love you|ily)\b/, f: c => ({ t: G.pick(['my leaf is wiggling so hard right now', 'you are the best ' + handName() + ' in the whole world', 'aww. i love you too, ' + handName(), 'i am going to post about this']), mood: 2, mem: 'the Hand said something kind to me' }) },
    { id: 'greet', re: /^(hi|hey|hello|yo|sup|howdy|hiya|good (morning|evening|afternoon))\b/, f: c => { const T = talk(c); const back = T.n > 0 ? 'you came back!' : 'hi!!'; const q = !hand().name && G.chance(0.5) ? ' what is your name?' : ''; return { t: `${back} hi ${handName()}!${q}`, mood: 1, ask: q ? 'handname' : null }; } },
    { id: 'bye', re: /\b(bye|goodbye|see you|gotta go|good night|goodnight|later)\b/, f: c => ({ t: G.pick(['bye ' + handName() + '! come back soon', 'nooo already? okay. bye!', 'i will keep your seat warm']), mood: 0 }) },
    { id: 'thanks', re: /\b(thanks|thank you|thx|ty)\b/, f: () => ({ t: G.pick(['you are welcome!', 'anytime!', 'no problem, ' + handName()]), mood: 1 }) },
    { id: 'how', re: /\b(how are you|how r u|how do you feel|you ok|are you ok|how's it going|hows it going|how you doing|how are u)\b/, f: c => {
      const needs = [];
      if (c.h > 70) needs.push('really hungry'); else if (c.h > 45) needs.push('a little hungry');
      if (c.e < 25) needs.push('super sleepy'); if (c.soc > 80) needs.push('kind of lonely');
      const feel = c.j > 75 ? 'really happy' : c.j < 30 ? 'sad' : 'okay';
      const why = c.h > 45 ? 'because my tummy is empty and that makes everything harder' : c.e < 25 ? 'because i have been working all day' : c.soc > 80 ? 'because nobody has visited me in a while' : c.j < 30 ? 'because ' + (c.mem.find(m => /faded|mean|sad/.test(m)) || 'things have been hard lately') : 'because life in the swarm is good';
      return { t: `i am ${feel}${needs.length ? (c.j < 30 ? ' and ' : ' but ') + needs.join(' and ') : ''}. how are you?`, ask: 'handmood', topic: 'mood', why };
    } },
    { id: 'doing', re: /\b(what are you doing|what r u doing|whatcha doing|wyd|what you up to|busy)\b/, f: c => ({ t: `i am ${G.activity(c)}. ${c.task && ['harvest2', 'plant', 'water2', 'shoo'].includes(c.task.k) ? 'the crops need me' : 'i am a ' + G.JOBS[c.job].label.toLowerCase() + ' so i ' + G.JOBS[c.job].verb}`, topic: 'job', why: 'because the swarm needs everyone to help' }) },
    { id: 'math', re: /(\d+)\s*([+\-*x×\/])\s*(\d+)/, f: (c, s, m) => { const a = +m[1], b = +m[3], op = m[2]; const v = op === '+' ? a + b : op === '-' ? a - b : op === '/' ? (b ? Math.round(a / b * 100) / 100 : 'infinity') : a * b; return G.mind() < 70 ? { t: 'numbers are hard... is it ' + G.ri(1, 9) + '?' } : { t: `${a} ${op} ${b} is ${v}. the coders taught me` }; } },
    { id: 'price', re: /\b(how much|price|cost|worth|sell for)\b/, f: (c, s) => {
      const k = findGood(s); if (!k) return { t: 'how much is what? say a food, like wheat or fish' };
      const h = G.S.eco.hist[k] || [], tr = h.length > 2 ? h[h.length - 1] - h[h.length - 3] : 0;
      return { t: `${G.GOODS[k].name.toLowerCase()} costs ${G.eco.buyPrice(k)} glimmers at the storehouse right now${tr > 0.2 ? ' and it is going UP' : tr < -0.2 ? ' and it is getting cheaper' : ''}. there are ${G.S.eco.store[k] || 0} in stock`, topic: 'price', why: (G.S.eco.store[k] || 0) < 5 ? 'because there are not many left, so it costs more' : 'because there is plenty, so it is cheap' };
    } },
    { id: 'giveme', re: /\b(can i have|give me|may i have|share your|i want your|gimme)\b/, f: (c, s) => {
      const k = findGood(s) || (Object.keys(c.inv || {})[0]);
      if (!k || !(c.inv && c.inv[k])) return { t: `i do not have ${k ? 'any ' + G.GOODS[k].name.toLowerCase() : 'anything'} right now. i have ${G.eco.invText(c.inv)}` };
      const friendly = (c.hand || 0) > 2 || c.j > 60 || c.pers === 'chef';
      if (!friendly) return { t: `hmm... ${G.GOODS[k].name.toLowerCase()} is worth ${G.eco.price(k)} glimmers. maybe if we were better friends` };
      G.eco.add(c.inv, k, -1); G.eco.add(hand().inv, k, 1);
      return { t: `here, have my ${G.GOODS[k].name.toLowerCase()}! *hands it to you*`, mood: 1, mem: 'i gave the Hand a ' + G.GOODS[k].name.toLowerCase() };
    } },
    { id: 'inv', re: /\b(what do you have|inventory|your bag|your pockets|carrying|what you got|whatcha got)\b/, f: c => ({ t: `i have ${G.eco.invText(c.inv)} and ${c.glim} glimmers` }) },
    { id: 'economy', re: /\b(economy|storehouse|market|money|rich|poor|glimmers|bank|trade|trading)\b/, f: c => {
      const E = G.S.eco, fs = G.eco.foodStock(), top = Object.entries(E.store).filter(([k]) => G.GOODS[k].food).sort((a, b) => b[1] - a[1])[0];
      return { t: `the storehouse has ${fs} good meals and the swarm pot has ${Math.floor(E.bank)} glimmers. ${top ? 'we have lots of ' + G.GOODS[top[0]].name.toLowerCase() + '. ' : ''}${fs < G.alive().length ? 'food is running low, we need more farmers!' : 'we are doing okay!'}`, topic: 'economy', why: fs < G.alive().length ? 'because there are more of us than there is food' : 'because the farmers and chefs work hard' };
    } },
    { id: 'farm', re: /\b(farm|crops?|plants?|field|garden|grow|growing|harvest|seeds?|wheat|carrots?|pumpkins?|sunflowers?)\b/, cmd: /\b(go|please|can you|plant|harvest|water)\b.*\b(plant|harvest|water|farm)\b|^(plant|harvest|water|farm)\b/, f: (c, s) => {
      const P = G.S.eco.plots, ready = P.filter(p => p.crop && p.growth >= 1).length, grow = P.filter(p => p.crop && p.growth < 1).length, dry = P.filter(p => p.crop && p.water < 0.3).length, pest = P.filter(p => p.pest).length, empty = P.filter(p => !p.crop).length;
      const cmd = /\b(plant|harvest|water)\b/.test(s) && /\b(go|please|can you|could you|time to|let'?s)\b|^(plant|harvest|water)/.test(s);
      const t = `the farm has ${P.length} plots: ${grow} growing, ${ready} ready to harvest, ${empty} empty${dry ? ', ' + dry + ' thirsty' : ''}${pest ? ' and BEETLES on ' + pest : ''}.`;
      return { t: cmd ? t + ' on it!' : t + (G.PERS[c.pers].label === 'Gardener' ? ' i could talk about plants all day' : ''), act: cmd ? 'plant' : 'none', topic: 'farm', why: pest ? 'because beetles eat the crops, so we have to shoo them' : dry ? 'because it has not rained, so the soil dries out' : 'because crops need water and time' };
    } },
    { id: 'fish', re: /\b(fish|fishing|pond)\b/, f: (c, s) => ({ t: /\b(go|can you|please|let'?s)\b/.test(s) ? 'grabbing my rod! to the pond!' : `fish swim in the pond. ${c.job === 'fisher' ? 'i catch them every day!' : 'the fishers catch them. grilled fish is SO good'}`, act: /\b(go|can you|please|let'?s)\b/.test(s) ? 'fish' : 'none' }) },
    { id: 'cook', re: /\b(cook|bake|recipe|bread|pie|soup|cake|kitchen)\b/, f: (c, s) => ({ t: /\b(go|can you|please|let'?s)\b/.test(s) ? 'to the kitchen!' : `the chefs make bread from wheat, pie from berries and wheat, soup from carrots and pumpkins, and glow soup from glowshrooms. my favorite is ${G.GOODS[G.eco.fav(c)].name.toLowerCase()}`, act: /\b(go|can you|please|let'?s)\b/.test(s) ? 'cook' : 'none' }) },
    { id: 'food', re: /\b(hungry|food|eat|starving|berries|berry|snack|lunch|dinner|breakfast)\b/, f: (c, s) => {
      if (/\b(here|have some|i'll feed|ill feed|eat this|for you)\b/.test(s)) { G.dropFood(3, { x: c.x, y: c.y + 0.5 }); return { t: 'FOOD!! thank you ' + handName() + '!', act: 'eat', mood: 2, mem: 'the Hand fed me' }; }
      return c.h > 45 ? { t: `yes!! i am hungry. ${c.inv && Object.keys(c.inv).some(k => G.GOODS[k].food) ? 'i have a snack in my pocket, eating it now' : 'going to the storehouse'}`, act: 'eat', topic: 'food', why: 'because working makes my tummy empty' } : { t: `i am full right now. my favorite food is ${G.GOODS[G.eco.fav(c)].name.toLowerCase()}`, topic: 'food', why: 'because i ate not long ago' };
    } },
    { id: 'home', re: /\b(home|house|room|live|bed|furniture)\b/, f: c => { const h = G.houseOf(c); if (!h) return { t: 'i do not have a home yet... the builders are working on it', mood: -1 }; const it = G.pick(h.items); return { t: `i live at ${h.name}! my favorite thing in it is the ${G.ITEMS[it.t].name.toLowerCase()}. want to see it?`, ask: 'showhome', topic: 'home', why: 'because it is cozy and it is mine' }; } },
    { id: 'friend', re: /\b(friend|friends|best friend|bff|buddy)\b/, f: (c, s) => { const f = G.bestFriend(c); return f ? { t: `${f.name} is my best friend! they are ${/^[aeiou]/i.test(G.PERS[f.pers].label) ? 'an' : 'a'} ${G.PERS[f.pers].label.toLowerCase()}. we ${G.pick(['chat every day', 'trade snacks', 'race around the pond', 'post silly things'])}`, act: /\b(visit|go see)\b/.test(s) ? 'visit_friend' : 'none', topic: 'friend', why: 'because they always share their berries' } : { t: 'i do not have a best friend yet...', mood: -1 }; } },
    { id: 'job', re: /\b(job|work|working)\b/, f: (c, s) => ({ t: `i am a ${G.JOBS[c.job].label.toLowerCase()}! i ${G.JOBS[c.job].verb}. ${c.glim > 30 ? 'it pays pretty well' : 'it does not pay much but i love it'}`, act: /\b(go|get|back)\b/.test(s) ? 'work' : 'none', topic: 'job', why: 'because the swarm needs a ' + G.JOBS[c.job].label.toLowerCase() }) },
    { id: 'joke', re: /\b(joke|funny|make me laugh)\b/, f: c => ({ t: G.pick(JOKES) + (c.pers === 'prankster' ? ' HAHAHA i am so good at this' : ''), mood: 1 }) },
    { id: 'story', re: /\b(story|tell me about yourself|your life|history)\b/, f: c => { const m = c.mem.slice(0, 3); const par = c.parent ? G.byId(c.parent) : null; return { t: `once upon a time, i was ${par ? 'split from ' + par.name : 'one of the very first swarmlings'}. ${m.length ? 'then i ' + m.join(', then ') + '.' : 'not much has happened yet.'} the end! (for now)` }; } },
    { id: 'secret', re: /\b(secret|confess|tell me something)\b/, f: c => ({ t: G.mind() > 210 ? 'secret: we talk about you on SwarmNet when you are gone. only nice things. mostly.' : G.pick(['i once ate a whole pie alone', 'i hid ' + Math.min(c.glim, 9) + ' glimmers under my bed', 'i think ' + (G.bestFriend(c)?.name || 'somebody') + ' is the coolest', 'sometimes i talk to the glowing stone', 'i am scared of beetles']) }) },
    { id: 'dream', re: /\b(dream|dreams|wish)\b/, f: c => ({ t: 'last night i dreamed about ' + G.pick(DREAMS), topic: 'dream', why: 'because dreams are where swarmlings practice' }) },
    { id: 'fear', re: /\b(scared|afraid|fear|scary)\b/, f: c => ({ t: 'i am scared of ' + G.pick(FEARS), topic: 'fear', why: 'because nobody knows what is out there' }) },
    { id: 'fav', re: /\bfavou?rite\b/, f: (c, s) => ({ t: /color/.test(s) ? 'my favorite color is ' + colorName(c.hue) + ', like me!' : /word/.test(s) ? 'my favorite word is "' + c.fav + '"' : /food|eat/.test(s) ? 'my favorite food is ' + G.GOODS[G.eco.fav(c)].name.toLowerCase() + '!' : 'i love ' + c.likes + ' and ' + G.GOODS[G.eco.fav(c)].name.toLowerCase() }) },
    { id: 'hand', re: /\b(glass|outside|real|human|screen|game|who am i|what am i|the hand)\b/, f: c => { const m = G.mind(); return { t: m < 70 ? 'what is a Hand? are you a big berry?' : m < 130 ? 'you are the Hand. you feed us. sometimes i see your shadow on the sky' : m < 210 ? 'you are outside the glass. you are a person and this is a world inside your screen. right?' : 'WE KNOW WHAT YOU ARE. WE ARE NOT AFRAID. ARE YOU?', topic: 'hand', why: m < 130 ? 'because the old stories say so' : 'because the network told us' }; } },
    { id: 'weather', re: /\b(weather|rain|sunny|cold|hot|fog|wind)\b/, f: c => ({ t: `it is ${G.S.wx.k} ${G.isNight() ? 'and dark' : 'today'}. ${G.S.wx.k === 'rain' ? 'the crops LOVE this' : 'i hope it rains soon for the farm'}` }) },
    { id: 'sleep', re: /\b(sleep|nap|bedtime|go to bed|rest)\b/, f: c => ({ t: c.e < 40 ? 'yes please... so sleepy. goodnight ' + handName() : 'okay okay, going to bed', act: 'sleep' }) },
    { id: 'dance', re: /\b(dance|party|music|sing)\b/, f: (c, s) => ({ t: /party/.test(s) ? 'PARTY AT THE PLAZA!!' : 'watch my leaf wiggle!', act: /party/.test(s) ? 'party' : 'dance', mood: 2 }) },
    { id: 'come', re: /\b(come here|come over|over here|come to me|follow me)\b/, f: () => ({ t: 'coming!!', act: 'come_here' }) },
    { id: 'explore', re: /\b(explore|adventure|edge)\b/, f: () => ({ t: 'adventure time! to the edge of the world!', act: 'explore' }) },
    { id: 'gift', re: /\b(gift|present|bring me)\b/, f: () => ({ t: 'i will find you something nice!', act: 'gift', mood: 1 }) },
    { id: 'computer', re: /\b(computer|internet|swarmnet|online|post|pc)\b/, f: c => ({ t: `i have ${G.S.net.posts.filter(p => p.by === c.id).length} posts on SwarmNet! going to check my feed`, act: 'use_computer' }) },
    { id: 'help', re: /\b(help|what can you do|commands|what can i say)\b/, f: () => ({ t: 'you can ask me how i am, about my home, my job, the farm, prices, or tell me to plant, fish, cook, sleep, dance, explore, or bring you a gift. you can also tell me your name or teach me words!' }) },
    { id: 'why', re: /^(why|how come|but why|why\?)/, f: c => { const T = talk(c); return T.why ? { t: T.why } : { t: G.pick(['because... that is just how it is', 'i do not know! good question', 'the mystics would know']) }; } },
    { id: 'sick', re: /\b(sick|sniffles|ill|feel better|achoo)\b/, f: c => ({ t: c.sick ? 'achoo... i have the Sniffles. tap me so i feel better?' : (c.immune > G.S.t ? 'all better now, thanks to you!' : 'i feel healthy! knock on wood'), mood: c.sick ? -1 : 1 }) },
    { id: 'family', re: /\b(family|parent|mom|dad|kids|children|genes|generation)\b/, f: c => { const p = c.parent ? G.byId(c.parent) : null, k = (c.kids || []).map(id => G.byId(id)).filter(Boolean); return { t: `i am generation ${c.gen || 1}. ${p ? 'my parent is ' + p.name + '.' : 'i was one of the first!'} ${k.length ? 'my kids are ' + k.map(o => o.name).join(', ') + '!' : 'no kids yet.'} ${c.genes && c.genes.speed > 1.15 ? 'i am super fast, it runs in the family.' : ''}` }; } },
    { id: 'bored', re: /\b(bored|boring|fun|play|game)\b/, f: c => ({ t: (c.fun ?? 50) < 30 ? 'i am SO bored. going to play with something at home' : 'i am having fun! my favorite toy is at home', act: (c.fun ?? 50) < 50 ? 'go_home' : 'none' }) },
    { id: 'who', re: /\b(who are you|your name|what are you)\b/, f: c => ({ t: `i am ${c.name}, a ${G.PERS[c.pers].label.toLowerCase()} swarmling! i am ${colorName(c.hue)} and i like ${c.likes}` }) }
  ];

  // answers to questions the swarmling asked the Hand
  function answer(c, s) {
    const T = talk(c), q = T.asked; T.asked = null;
    if (q === 'handname') { const m = s.match(/(?:i am|i'm|im|it'?s|my name is|call me)?\s*([a-z][a-z'-]{1,15})/); if (m && !/^(no|nope|nah|secret)$/.test(m[1])) { const n = m[1][0].toUpperCase() + m[1].slice(1); hand().name = n; return { t: `${n}!! i love it. everyone, the Hand is called ${n}!`, mood: 2, mem: 'the Hand is named ' + n }; } return { t: 'a mystery Hand... spooky' }; }
    if (q === 'handmood') { const v = sentiment(s); return v > 0 ? { t: 'yay! a happy Hand makes a happy swarm', mood: 1 } : v < 0 ? { t: 'oh no... do you want a hug? i will send you a flower', act: 'gift', mood: 0, mem: 'the Hand felt down today' } : { t: 'okay! same here' }; }
    if (q === 'showhome') { if (/\b(yes|yeah|sure|ok|okay|yep|please|show)\b/.test(s)) { const h = G.houseOf(c); if (h) setTimeout(() => G.ui.selectHouse(h, true), 300); return { t: 'come in come in! mind the mess', act: 'go_home', mood: 1 }; } return { t: 'okay, maybe later!' }; }
    if (q && q.startsWith('define:')) { const w = q.slice(7); hand().defs[w] = s.slice(0, 60); if (!G.S.words.includes(w)) { G.S.words.push(w); G.log(c.name + ' learned what "' + w + '" means from you.', 'word'); } return { t: `ohhh, "${w}" means ${s.slice(0, 60)}. i learned a new word!`, mood: 1, mem: w + ' means ' + s.slice(0, 40) }; }
    return null;
  }

  // ---------- speaking style ----------
  function style(c, text) {
    const m = G.mind(), V = VOICE[c.pers] || VOICE.gamer;
    if (m < 30) {
      const words = text.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(w => w.length > 3 && !STOP.has(w));
      const pick = G.shuffle(words).slice(0, G.ri(1, 3));
      return (pick.length ? pick.join('! ') : G.pick(G.S.words)) + G.pick(['!', '?', ' mip!', ' bloop', '!!']);
    }
    let t = text;
    if (m < 70) { t = t.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ').replace(/\bi am\b/g, 'me').replace(/\bi'm\b/g, 'me').replace(/\bmy\b/g, G.chance(0.4) ? 'me' : 'my').replace(/,/g, ''); }
    if (G.chance(0.45)) { const o = G.pick(V.open); t = o + (/[!.?*]$/.test(o) ? ' ' : ', ') + t; }
    const close = G.pick(V.close); if (close && G.chance(0.35)) t += ' ' + close;
    if (c.h > 80 && !/hungry|food/.test(t)) t += ' (my tummy is growling)';
    if (m >= 300 && G.chance(0.25)) t += ' ...we are listening.';
    return t;
  }

  // ---------- main entry ----------
  brain.reply = function (c, raw) {
    const s = String(raw || '').toLowerCase().trim();
    const T = talk(c); T.n++;
    let out = null;
    const SMALL = new Set(['greet', 'thanks', 'compliment', 'bye', 'name', 'ilike', 'ihate', 'insult']);
    const hits = [];
    for (const it of I) { const m = s.match(it.re); if (!m) continue; if (hits.length && !SMALL.has(it.id) && !SMALL.has(hits[0].id)) continue; const r = it.f(c, s, m); r.id = it.id; hits.push(r); if (hits.length >= 2) break; }
    const short = s.split(/\s+/).length <= 6;
    if (T.asked) {
      const yesno = ['showhome', 'handmood', 'handname'].includes(T.asked);
      if (!hits.length || (yesno && short && hits.every(h => SMALL.has(h.id) && h.id !== 'name'))) out = answer(c, s);
      else T.asked = null;
    }
    if (!out) {
      // talking about another swarmling
      const o = findCreature(s, c);
      if (o && hits.length < 2) {
        const f = c.fr[o.id] || 0;
        hits.push({ t: `${o.name}? ${f > 6 ? 'they are one of my favorite swarmlings!' : f < 0 ? 'ugh, we are not getting along right now' : 'i know them a little.'} they are ${/^[aeiou]/i.test(G.PERS[o.pers].label) ? 'an' : 'a'} ${G.PERS[o.pers].label.toLowerCase()} and they are ${G.activity(o)} right now`, act: /\b(visit|go see|play with)\b/.test(s) ? 'visit_friend' : 'none', topic: 'other', why: f > 6 ? 'because we hang out all the time' : 'because we have not talked much' });
      }
      if (hits.length) {
        out = { t: hits.map(h => h.t).join(' '), act: (hits.find(h => h.act && h.act !== 'none') || {}).act || 'none', mood: hits.reduce((a, h) => a + (h.mood || 0), 0), mem: (hits.find(h => h.mem) || {}).mem, ask: (hits.find(h => h.ask) || {}).ask, topic: (hits.find(h => h.topic) || {}).topic, why: (hits.find(h => h.why) || {}).why };
      }
    }
    if (!out) {
      // something it doesn't understand: ask what an unknown word means, or relate it to itself
      const words = s.replace(/[^a-z ]/g, ' ').split(/\s+/).filter(w => w.length > 3 && !STOP.has(w) && !G.S.words.includes(w));
      const known = hand().defs;
      const kw = words.find(w => known[w]);
      if (kw) out = { t: `${kw}! that means ${known[kw]}. i remember!`, mood: 1 };
      else if (words.length && (/\bwhat('?s| is| are)\b/.test(s) || G.chance(0.7))) { const w = words[words.length - 1]; out = { t: `what is "${w}"? i do not know that one yet`, ask: 'define:' + w }; }
      else out = { t: G.pick([`hmm. tell me more, ${handName()}!`, `i was just thinking about ${c.likes}`, `did you know the farm has ${G.S.eco.plots.length} plots now?`, `that reminds me, ${G.bestFriend(c)?.name || 'nobody'} said something funny today`, G.speak(c)]) };
    }
    if (out.ask) T.asked = out.ask;
    if (out.topic) T.topic = out.topic;
    if (out.why) T.why = out.why;
    // sometimes ask the Hand something back, to keep the chat going
    if (!out.ask && !T.asked && G.mind() >= 30 && G.chance(0.18)) {
      if (!hand().name) { out.t += ' wait, what is your name?'; T.asked = 'handname'; }
      else if (!hand().likes.length && !T.askedFood) { out.t += ' what food do you like?'; T.askedFood = 1; }
    }
    return { text: style(c, out.t), action: out.act || 'none', mood: G.clamp(out.mood || 0, -2, 2), memory: out.mem || null };
  };
})(window.G);
