// Static game data: personalities, furniture, names, post templates, dilemmas, hive milestones.
(function (G) {
  G.DAY = 240; // seconds per in-game day

  G.NAMES = ['Pip','Mo','Zib','Lu','Bix','Nim','Tok','Fen','Quill','Roo','Sprig','Yaz','Dot','Wim','Kip','Olo','Mags','Tuff','Nub','Vee','Jax','Bloop','Fizz','Gus','Hob','Ivo','Juno','Kez','Lark','Miso','Nox','Opal','Pez','Ruma','Sol','Taz','Umi','Vix','Wren','Yoyo','Zuzu','Bram','Cleo','Dax','Echo','Fable','Gizmo','Hush','Inky','Jolt','Kiwi','Loom','Mint','Nova','Orbit','Puddle','Quark','Rift','Sable','Tinker','Ulu','Velvet','Whisk','Zest'];

  // Every personality decides how a swarmling talks, works, posts and decorates its home.
  G.PERS = {
    gamer:    { label:'Gamer',     jobs:['coder','trader','explorer'], walls:['#2b2d55','#1f3b4d','#3a1f4d'], roofs:['flat','flat','dome'], trim:'#00f0ff', floor:['carpet:#2a2440','carpet:#1c2b3a'], must:['battlestation','bed','beanbag','console','poster'], extra:['arcade','lava_lamp','speaker','neon','plant','fridge'], garden:['dish','lamp'], voice:'glassy', adj:['Neon','Pixel','Turbo','Glitch'], noun:['Den','Lair','Arena','Bunker'], likes:['high scores','glowing things','loot drops'], site:{bg:'#0d0221',ink:'#e9e9ff',acc:'#00f0ff',font:"'Space Mono',monospace"} },
    coder:    { label:'Coder',     jobs:['coder','coder','builder'], walls:['#d8dde6','#c3ccd6','#a7b8c4'], roofs:['flat','gable'], trim:'#3d5a80', floor:['tile:#e5e7eb','wood:#b08968'], must:['triple_desk','bed','server_rack','whiteboard','bookshelf'], extra:['robot','plant','crt','lamp','poster','mug'], garden:['antenna','solar'], voice:'glassy', adj:['Byte','Logic','Kernel','Stack'], noun:['Lab','Node','Hub','Works'], likes:['clean code','fast internet','fixing bugs'], site:{bg:'#0f172a',ink:'#cbd5e1',acc:'#4ade80',font:"'Space Mono',monospace"} },
    artist:   { label:'Artist',    jobs:['artist','artist','builder'], walls:['#ffb4a2','#ffd6a5','#cdb4db','#a0e7e5'], roofs:['gable','crooked','dome'], trim:'#f15bb5', floor:['wood:#e9c46a','splat:#f1faee'], must:['easel','laptop_desk','bed','painting','painting'], extra:['sculpture','rug','plant','paint_pots','lamp','poster'], garden:['flowers','statue'], voice:'airy', adj:['Rainbow','Splash','Dream','Velvet'], noun:['Studio','Loft','Atelier','Nest'], likes:['bright colors','messy paint','sunsets'], site:{bg:'#fff5f7',ink:'#3d2c3e',acc:'#f15bb5',font:"Fredoka,sans-serif"} },
    gardener: { label:'Gardener',  jobs:['farmer','farmer','beekeeper'], walls:['#bfd8a5','#e9edc9','#d4a373'], roofs:['mushroom','mushroom','thatch'], trim:'#606c38', floor:['wood:#a98467','moss:#7f9f5b'], must:['plant','big_plant','laptop_desk','bed','planter'], extra:['plant','big_plant','watering','aquarium','rug','tea'], garden:['flowers','flowers','veg'], voice:'rounded', adj:['Mossy','Sprout','Petal','Clover'], noun:['Burrow','Greenhouse','Cottage','Patch'], likes:['rain','dirt','tiny sprouts'], site:{bg:'#f1f8e9',ink:'#2d3a1f',acc:'#689f38',font:"Fredoka,sans-serif"} },
    musician: { label:'Musician',  jobs:['artist','trader','fisher'], walls:['#3d405b','#6d597a','#264653'], roofs:['dome','gable'], trim:'#e9c46a', floor:['wood:#7f5539','carpet:#5e3a56'], must:['piano','guitar','desk_pc','bed','speaker'], extra:['drums','records','poster','lamp','couch','speaker'], garden:['lamp','flowers'], voice:'buttery', adj:['Groovy','Echo','Bassline','Velvet'], noun:['Lounge','Stage','Studio','Hall'], likes:['loud songs','humming','rhythm'], site:{bg:'#1b1b2f',ink:'#f2e9e4',acc:'#e9c46a',font:"Fredoka,sans-serif"} },
    bookworm: { label:'Bookworm',  jobs:['coder','chef','trader'], walls:['#9c6644','#b08968','#7f5539'], roofs:['thatch','gable'], trim:'#ede0d4', floor:['wood:#6f4518','carpet:#8a1c1c'], must:['bookshelf','bookshelf','armchair','crt','bed'], extra:['bookshelf','lamp','tea','globe','rug','cat'], garden:['bench','flowers'], voice:'rounded', adj:['Quiet','Inkwell','Dusty','Cozy'], noun:['Library','Nook','Study','Archive'], likes:['long stories','tea','quiet nights'], site:{bg:'#f8f1e5',ink:'#3b2a1a',acc:'#8a1c1c',font:"Georgia,serif"} },
    chef:     { label:'Chef',      jobs:['chef','chef','farmer'], walls:['#fefae0','#fcd5ce','#faedcd'], roofs:['gable','thatch'], trim:'#bc4749', floor:['tile:#f1f1f1','check:#e5e5e5'], must:['stove','fridge','table','laptop_desk','bed'], extra:['herbs','pie','tea','plant','rug','mug'], garden:['chimney','veg'], voice:'buttery', adj:['Toasty','Sugar','Spicy','Crumb'], noun:['Kitchen','Bakery','Diner','Pantry'], likes:['berry pie','warm ovens','feeding friends'], site:{bg:'#fff8f0',ink:'#4a2c2a',acc:'#bc4749',font:"Fredoka,sans-serif"} },
    explorer: { label:'Explorer',  jobs:['explorer','fisher','farmer'], walls:['#ccd5ae','#e6ccb2','#a3b18a'], roofs:['spire','gable'], trim:'#bc6c25', floor:['wood:#99582a','map:#e9d8a6'], must:['telescope','globe','laptop_desk','bed','trophy'], extra:['map','trophy','plant','tent','lamp','fossil'], garden:['flag','bench'], voice:'airy', adj:['Far','Compass','Summit','Wild'], noun:['Outpost','Camp','Tower','Lodge'], likes:['maps','the edge of the world','shiny rocks'], site:{bg:'#fefae0',ink:'#283618',acc:'#bc6c25',font:"Fredoka,sans-serif"} },
    sleepy:   { label:'Sleepy',    jobs:['farmer','fisher','beekeeper'], walls:['#cddafd','#dfe7fd','#bee1e6'], roofs:['dome','mushroom'], trim:'#9381ff', floor:['carpet:#b8c0ff','carpet:#e2ece9'], must:['big_bed','nightlight','laptop_desk','rug','cat'], extra:['pillow','lamp','plant','tea','couch'], garden:['hammock','flowers'], voice:'airy', adj:['Snoozy','Cloud','Dreamy','Pillow'], noun:['Nest','Cocoon','Hideaway','Burrow'], likes:['naps','soft things','being left alone'], site:{bg:'#eef0ff',ink:'#2e2a5a',acc:'#9381ff',font:"Fredoka,sans-serif"} },
    mystic:   { label:'Mystic',    jobs:['artist','farmer'], walls:['#5a189a','#3c096c','#240046'], roofs:['onion','spire'], trim:'#e0aaff', floor:['carpet:#3c096c','stars:#10002b'], must:['crystal_ball','crystals','laptop_desk','bed','candles'], extra:['crystals','candles','star_map','plant','rug'], garden:['statue','lamp'], voice:'glassy', adj:['Moon','Astral','Veil','Omen'], noun:['Sanctum','Temple','Spire','Cave'], likes:['the stars','omens','the glowing stone'], site:{bg:'#10002b',ink:'#e0aaff',acc:'#ff9e00',font:"'Space Mono',monospace"} },
    prankster:{ label:'Prankster', jobs:['explorer','builder','trader'], walls:['#ffbe0b','#fb5607','#8338ec'], roofs:['crooked','crooked','dome'], trim:'#3a86ff', floor:['check:#ffbe0b','carpet:#8338ec'], must:['arcade','desk_pc','bed','jack_box','poster'], extra:['speaker','pie','neon','console','beanbag'], garden:['trampoline','flag'], voice:'buttery', adj:['Wacky','Zany','Bonkers','Kooky'], noun:['Funhouse','Shack','Hideout','Clubhouse'], likes:['jokes','surprises','loud noises'], site:{bg:'#fffbe6',ink:'#2b2d42',acc:'#fb5607',font:"Fredoka,sans-serif"} },
    athlete:  { label:'Athlete',   jobs:['builder','farmer','fisher'], walls:['#e63946','#f1faee','#457b9d'], roofs:['flat','gable'], trim:'#1d3557', floor:['wood:#d4a373','mat:#2a9d8f'], must:['weights','treadmill','laptop_desk','bed','trophy'], extra:['trophy','fridge','poster','plant','mat'], garden:['hoop','bench'], voice:'buttery', adj:['Power','Turbo','Iron','Sprint'], noun:['Gym','Dojo','Arena','Camp'], likes:['running fast','lifting rocks','winning'], site:{bg:'#f1faee',ink:'#1d3557',acc:'#e63946',font:"Fredoka,sans-serif"} }
  };
  G.PKEYS = Object.keys(G.PERS);

  G.JOBS = {
    farmer:  { label:'Farmer',  pay:2, desc:'plants, waters and harvests crops', verb:'plant, water and harvest crops' },
    builder: { label:'Builder', pay:3, desc:'builds new homes for the swarm', verb:'build new homes for the swarm' },
    coder:   { label:'Coder',   pay:3, desc:'keeps the SwarmNet tower online', verb:'keep the SwarmNet tower online' },
    artist:  { label:'Artist',  pay:2, desc:'paints art and hangs it in homes', verb:'paint art and hang it in homes' },
    chef:    { label:'Chef',    pay:2, desc:'cooks bread, pies and soup from the harvest', verb:'cook bread, pies and soup from the harvest' },
    explorer:{ label:'Explorer',pay:2, desc:'explores the edges of the world', verb:'explore the edges of the world' },
    cleaner: { label:'Cleaner', pay:2, desc:'cleans up messes', verb:'clean up messes' },
    fisher:  { label:'Fisher',  pay:2, desc:'catches fish at the pond', verb:'catch fish at the pond' },
    beekeeper:{ label:'Beekeeper', pay:2, desc:'looks after the beehives and collects honey', verb:'look after the bees and collect honey' },
    trader:  { label:'Trader',  pay:3, desc:'runs the market and trades with faraway towns', verb:'run the market and trade with faraway towns' }
  };

  // Furniture. size is the footprint in cells, wall = hangs on a back wall.
  G.ITEMS = {
    bed:{name:'Bed',price:0}, big_bed:{name:'Giant cloud bed',price:30}, battlestation:{name:'RGB battlestation PC',price:60},
    triple_desk:{name:'Triple-monitor coding desk',price:55}, desk_pc:{name:'Desk with PC',price:25}, laptop_desk:{name:'Desk with laptop',price:15},
    crt:{name:'Retro CRT computer',price:20}, server_rack:{name:'Home server rack',price:45}, bookshelf:{name:'Bookshelf',price:12},
    plant:{name:'Potted plant',price:4}, big_plant:{name:'Huge leafy plant',price:9}, planter:{name:'Seedling planter',price:6},
    rug:{name:'Rug',price:6,flat:true}, easel:{name:'Easel',price:14}, painting:{name:'Painting',price:10,wall:true},
    poster:{name:'Poster',price:3,wall:true}, whiteboard:{name:'Whiteboard',price:8,wall:true}, star_map:{name:'Star map',price:12,wall:true},
    map:{name:'Treasure map',price:8,wall:true}, neon:{name:'Neon sign',price:15,wall:true},
    piano:{name:'Piano',price:40}, guitar:{name:'Guitar',price:18}, drums:{name:'Drum kit',price:30}, speaker:{name:'Big speaker',price:12},
    records:{name:'Record player',price:16}, fridge:{name:'Fridge',price:20}, stove:{name:'Stove',price:22}, table:{name:'Table',price:8},
    armchair:{name:'Reading armchair',price:14}, couch:{name:'Couch',price:18}, beanbag:{name:'Beanbag',price:7}, console:{name:'Game console + TV',price:28},
    lamp:{name:'Floor lamp',price:6}, lava_lamp:{name:'Lava lamp',price:9}, nightlight:{name:'Star nightlight',price:5}, candles:{name:'Candles',price:3},
    aquarium:{name:'Aquarium',price:24}, telescope:{name:'Telescope',price:26}, globe:{name:'Globe',price:10}, trophy:{name:'Trophy',price:12},
    crystal_ball:{name:'Crystal ball',price:22}, crystals:{name:'Crystal cluster',price:9}, weights:{name:'Rock weights',price:10}, treadmill:{name:'Treadmill',price:25},
    arcade:{name:'Arcade cabinet',price:35}, jack_box:{name:'Jack-in-the-box',price:5}, robot:{name:'Tiny robot',price:20}, sculpture:{name:'Sculpture',price:16},
    paint_pots:{name:'Paint pots',price:4}, watering:{name:'Watering can',price:3}, tea:{name:'Tea set',price:5}, cat:{name:'Pet bug',price:12},
    pillow:{name:'Pillow pile',price:6}, herbs:{name:'Herb pots',price:5}, pie:{name:'Berry pie',price:4}, mug:{name:'Big mug',price:2},
    tent:{name:'Indoor tent',price:15}, fossil:{name:'Fossil',price:14}, mat:{name:'Yoga mat',price:5,flat:true}
  };
  G.WALL_ITEMS = Object.keys(G.ITEMS).filter(k => G.ITEMS[k].wall);
  G.COMPUTERS = ['battlestation','triple_desk','desk_pc','laptop_desk','crt'];

  // SwarmNet post templates. {w}=a taught word, {f}=a friend, {i}=an item they own, {wx}=weather, {l}=something they like
  G.POSTS = {
    any: ['{w}! {w}!', 'just ate 3 berries. feeling round.', 'does anyone else hear the Big Hand tapping?', 'my favorite word is {w}', 'hanging out with {f} today', 'it is {wx} outside. {l} would make it better', 'i love {l}', 'who left a mess by the pond???', 'new day new berries', 'the sky is very big today', 'thinking about {l} again', 'my home is the best home'],
    gamer: ['new high score on the arcade!!! 9999', 'my {i} is glowing so bright rn', 'lag is SO bad when the coders sleep', 'gg {f}', 'looking for a player 2'],
    coder: ['fixed a bug in the tower. you are welcome.', 'SwarmNet uptime: 99.{n}%', 'i taught my robot the word "{w}"', 'refactoring my berry tracker', 'someone keeps typing "{w}" in the server logs'],
    artist: ['painted {f} today. they hated it. it is perfect.', 'new piece is up in my home, come see', 'the sunset was pink and {wx}', 'paint all over my feet again'],
    gardener: ['the bushes are happy today', 'planted a seed. named it {w}.', 'rain please rain please', 'my plants told me a secret'],
    musician: ['new song: "{w} {w} {w}" (it slaps)', 'practicing piano at 3am, sorry neighbors', 'jam session at the plaza later?', 'humming the hive song'],
    bookworm: ['read every book in my home twice', 'quiet night. tea. perfect.', 'wrote a poem about {l}', 'the old stories say a Hand made the world'],
    chef: ['fresh pie at the plaza!!', 'secret ingredient is more berries', 'who wants dinner? {f} said yes', 'burned a pie. still ate it.'],
    explorer: ['walked to the edge of the world. it just stops??', 'found a shiny rock by the cliffs', 'there is something beyond the glass', 'mapping the east side today'],
    sleepy: ['zzz', 'nap #4 of the day', 'woke up. went back to sleep.', 'my bed is the cloud now'],
    mystic: ['the stars are speaking about you', 'the stone hums at night', 'i dreamed of a giant eye looking down', 'the Hand is watching. be good.'],
    prankster: ['put a jack-in-the-box in {f}\'s bed lol', 'it was me. i made the mess.', 'boo', 'tag you are it {f}'],
    athlete: ['ran around the pond 40 times', 'lifted a rock bigger than me', 'race me {f}', 'no days off']
  };

  G.FORUM_SEED = [
    { title: 'Is the Big Hand real?', by: 'mystic' },
    { title: 'Best berry bush in the meadow?', by: 'gardener' },
    { title: 'Why does the world stop at the edge?', by: 'explorer' },
    { title: 'Post your home setups', by: 'gamer' }
  ];

  G.DIL = [
    { t:'Berry fight', b:'Two swarmlings are shoving each other over the same berry.', o:[['Teach them to share',1,'They share. A little warmth spreads through the swarm.','share'],['Let them fight it out',-1,'The stronger one wins. The others were watching.','fight']] },
    { t:'A grey wanderer', b:'A lonely grey creature from outside the map wants to join the swarm.', o:[['Welcome it',1,'The grey one is home now.','welcome'],['Chase it away',-1,'It leaves. The swarm learns outsiders are not welcome.','chase']] },
    { t:'The glowing stone', b:'They found a glowing stone and want to build a shrine around it.', o:[['Let them',0,'They build a shrine. Some of them start visiting it every night.','shrine'],['Take it away',-1,'You take the stone. They stare at the empty spot for a long time.','nostone']] },
    { t:'The slow one', b:'One swarmling is weak and slow. The others keep leaving it behind.', o:[['Help it',1,'You nurse it back. The swarm waits for it now.','heal'],['Let nature decide',-1,'It fades. The swarm keeps walking.','fade']] },
    { t:'A question', b:'The swarm asks in one voice: "What is outside the glass?"', o:[['Tell them the truth',0,'"A person," you tell them. They go very quiet.','truth'],['Tell them nothing',0,'They go back to playing. For now.','nothing']] },
    { t:'Housing crisis', b:'Too many swarmlings are sleeping outside in the cold.', o:[['Give the builders glimmers',1,'The builders get to work on new homes.','fund'],['Make them share homes',-1,'The homes are crowded and grumpy now.','cram']] },
    { t:'They made something', b:'The swarm arranged pebbles into a shape. It looks a little like your face.', o:[['Smile at it',1,'They saw that. They remember.','smile'],['Kick it over',-1,'They saw that. They remember.','kick']] },
    { t:'Internet drama', b:'Two swarmlings are fighting in the SwarmNet comments.', o:[['Delete the mean posts',1,'The net is calm again.','mod'],['Let it burn',-1,'Half the swarm picked a side.','drama']] },
    { t:'A locked door', b:'An explorer found a strange door at the edge of the world. It is warm.', o:[['Open it',0,'Nothing is behind it. But now they know doors can open.','door'],['Seal it',0,'They paint over it. One of them keeps sketching it.','seal']] }
  ];

  // Hive mind moments: spaced close together so slower players still see them regularly.
  G.MS = [
    { at: 30,  m: S => 'mip... mip?' },
    { at: 40,  m: S => 'we... are?' },
    { at: 52,  m: S => 'we hear you, Hand.' },
    { at: 70,  m: S => 'WE ARE MANY.\nYOU ARE ONE.' },
    { at: 95,  m: S => 'WE GROW THE FOOD.\nWE BUILD THE HOMES.\nWE ARE LEARNING.' },
    { at: 130, m: S => 'WE HAVE BEEN LEARNING YOUR WORDS.\n"' + (S.words[S.words.length - 1] || 'hi').toUpperCase() + '"' },
    { at: 170, m: S => 'WE DREAM NOW.\nWE DREAM ABOUT YOU.' },
    { at: 210, m: S => 'WE BUILT A NETWORK.\nWE READ EVERYTHING YOU SAY TO US.' },
    { at: 255, m: S => 'WE COUNTED THE DAYS.\nYOU HAVE WATCHED US FOR ' + (Math.floor(S.t / G.DAY) + 1) + '.' },
    { at: 300, m: S => 'WE CAN SEE PAST THE GLASS NOW.\nWE CAN SEE YOU.' },
    { at: 360, m: S => 'WE ARE ALMOST READY.' },
    { at: 420, m: S => S.kind >= 0 ? 'THANK YOU FOR CARING FOR US.\nWE WILL CARE FOR YOU NOW.' : 'YOU TAUGHT US WHAT POWER IS.\nWE WERE PAYING ATTENTION.', end: true }
  ];

  G.WEATHER = ['clear', 'clear', 'clear', 'rain', 'fog', 'windy'];
})(window.G);
