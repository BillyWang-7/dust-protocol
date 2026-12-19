// Singapore roster role snapshot. These are game-plan preferences, never attributes or ratings.
const MajorStyles = (() => {
  const refs=Object.freeze({
    vitality:'https://vitality.gg/en-world/pages/major-singapour',
    navi:'https://navi.gg/en/teams/cs2',
    spirit:'https://bo3.gg/news/exclusive-sh1ro-i-don-t-care-about-the-lack-of-an-mvp-i-m-just-not-interested-in-it',
    mouz:'https://www.hltv.org/news/45542/sycrone-what-fans-will-respect-the-most-is-if-we-play-good-counter-strike',
    mouzLead:'https://www.hltv.org/news/45527/torzsi-on-mouzs-new-structure-xertion-and-sycrone-want-the-best-out-of-me',
    falcons:'https://www.hltv.org/news/46217/why-falcons-failed-to-recapture-the-cologne-magic-in-singapore',
    falconsAwp:'https://www.hltv.org/news/46119/visualized-every-team-at-pgl-major-singapore-stage-3',
    furia:'https://www.hltv.org/news/43208/fallen-falcons-and-vitality-are-coming-for-blood-now-i-think-weve-got-their-respect',
    stage1:'https://www.hltv.org/news/46015/visualized-every-team-at-pgl-major-singapore-stage-1',
    stage2:'https://www.hltv.org/news/46069/visualized-every-team-at-pgl-major-singapore-stage-2',
    stage3:'https://www.hltv.org/news/46119/visualized-every-team-at-pgl-major-singapore-stage-3',
    futLead:'https://www.hltv.org/news/46025/sunpayus-opens-up-about-early-struggles-in-cs2-what-didnt-work-in-g2-and-signing-with-fut',
    mongolLead:'https://www.hltv.org/news/45882/techno-it-almost-feels-like-we-are-playing-with-two-igls',
    mongolAwp:'https://www.hltv.org/news/45441/cobrazera-returns-to-the-mongolz-starting-five-for-fissure-playground-3',
    nemigaAwp:'https://www.hltv.org/news/46120/nemiga-come-back-from-0-7-to-secure-stage-3-spot-over-mibr',
    g2:'https://g2esports.com/pages/team/cs-go',
    oneLead:'https://www.hltv.org/news/46159/nafany-when-it-was-2021-or-2022-making-the-major-was-like-a-happy-new-year-but-now-its-like-regular-holidays',
    oneAwp:'https://www.hltv.org/news/46146/aurora-off-to-losing-start-in-singapore-after-loss-to-1win',
    mibrLead:'https://www.dust2.com.br/noticias/77087/kakavel-revela-bastidores-da-contratacao-de-lnz',
    mibrAwp:'https://www.hltv.org/news/45013/mibr-confirm-nqz-signing',
    astralis:'https://astralis.gg/esports',
    auroraLead:'https://www.hltv.org/news/45082/official-aurora-complete-rebuild-with-kyxsan',
    betboomAwp:'https://www.hltv.org/news/45907/zorte-we-just-need-to-focus-on-how-we-play-as-a-team',
    legacyLead:'https://www.hltv.org/news/43812/official-legacy-sign-art',
    legacyAwp:'https://www.hltv.org/news/46192/nip-beat-legacy-in-triple-ot-to-complete-run-from-stage-1-to-the-pgl-major-singapore-playoffs',
    furiaLead:'https://www.hltv.org/news/46238/furia-reach-second-consecutive-major-final-with-2-0-victory-over-1win'
  });
  const weights=Object.freeze({
    entry:    {buy:'entry',  entry:9,support:-3,lurk:-3,anchor:-4,reserve:2},
    awp:      {buy:'scope',  entry:-7,support:-1,lurk:-1,anchor:3,reserve:0},
    anchor:   {buy:'rifle',  entry:-3,support:0,lurk:1,anchor:10,reserve:-4},
    lurk:     {buy:'rifle',  entry:-4,support:0,lurk:14,anchor:2,reserve:0},
    support:  {buy:'utility',entry:-4,support:11,lurk:0,anchor:2,reserve:3},
    rifle:    {buy:'rifle',  entry:2,support:0,lurk:0,anchor:0,reserve:0},
    igl:      {buy:'utility',entry:0,support:4,lurk:0,anchor:0,reserve:6},
    frontIgl: {buy:'entry',  entry:7,support:3,lurk:-2,anchor:-1,reserve:5},
    flexIgl:  {buy:'utility',entry:3,support:5,lurk:-1,anchor:0,reserve:6},
    // Positive and negative tactical preferences, not speed/aim/stat changes.
    ctAnchor: {buy:null,anchor:10,reserve:-5},
    ctRoam:   {buy:null,anchor:-5,reserve:10},
    lurkIgl:  {buy:'utility',entry:-4,support:3,lurk:12,reserve:4},
    roamIgl:  {buy:'utility',support:4,anchor:-4,reserve:11},
    flex:     {buy:null},
    secondVoice:{buy:null,support:2,reserve:3},
    opening:{buy:null,entry:4},
    utilityFlex:{buy:'utility',support:5},
    lateSupport:{buy:null,entry:-2,support:6},
    extremity:{buy:null,entry:-1,lurk:5}
  });
  const groups={
    vitality:[['apEX','igl','vitality'],['ZywOo','awp','vitality'],['ropz','lurk','vitality'],['flameZ','entry','vitality'],['mezii','support','vitality']],
    natus_vincere:[['Aleksib','igl','navi'],['b1t','anchor','navi'],['iM','rifle','navi'],['w0nderful','awp','navi'],['makazze','entry','navi']],
    spirit:[['donk','entry','spirit'],['sh1ro','awp','spirit']],
    mouz:[['xelex','entry','mouz'],['torzsi','awp','mouz'],['xertioN','flexIgl','mouzLead']],
    falcons:[['karrigan','frontIgl','falcons'],['m0NESY','awp','falconsAwp']],
    furia:[['molodoy','awp','furia'],['FalleN','igl','furiaLead']],
    // Stage 2: documented roles or explicitly reported positional patterns.
    fut_esports:[['SunPayus','awp','stage2'],['Krabeni','lurkIgl','futLead']],
    nemiga_gaming:[['robo','frontIgl','stage2'],['SYPH0','ctAnchor','stage2'],['khaN','awp','nemigaAwp']],
    g2_esports:[['r1nkle','awp','g2'],['MATYS','rifle','g2'],['huNter-','igl','futLead'],['HeavyGod','ctAnchor','stage2']],
    the_one:[['nafany','igl','oneLead'],['ArtFr0st','awp','oneAwp']],
    astralis:[['siuhy','igl','astralis'],['phzy','awp','astralis']],
    the_mongolz:[['bLitz','roamIgl','stage2'],['nin9','flexIgl','mongolLead'],['910','awp','mongolAwp']],
    mibr:[['LNZ','igl','mibrLead'],['nqz','awp','mibrAwp'],['insani','ctRoam','stage2']],
    // Stage 3 text does not support extrapolating whole-team metrics to each player.
    aurora_gaming:[['woxic','awp','stage3'],['kyxsan','igl','auroraLead']],
    bb_team:[['zorte','awp','betboomAwp']],
    legacy:[['arT','igl','legacyLead'],['try','awp','legacyAwp'],['latto','ctAnchor','stage3']]
  };
  const neutral={buy:null,entry:0,support:0,lurk:0,anchor:0,reserve:0};
  const adapt={
    'natus_vincere/b1t':{entry:0,lurk:11,tSource:refs.stage2}, // Official CT anchor; measured T lurking.
    'vitality/ropz':{anchor:8,ctSource:refs.stage3}, // Official T lurker; HLTV identifies a CT anchor.
    'vitality/zywoo':{entry:-2,anchor:2,tSource:refs.stage3} // Same AWP identity; less reluctance to join the lead.
  };
  const profiles=new Map();
  for(const [team,rows] of Object.entries(groups))for(const [handle,role,source] of rows){
    const key=team+'/'+handle.toLowerCase();
    profiles.set(key,Object.freeze({team,handle,role,source:refs[source],...neutral,...weights[role],...adapt[key]}));
  }
  // HLTV's Stage 1 chart roles are transcribed independently of rating:
  // each player has a CT position, a T position, and a published category when visible.
  // Codes: CT A anchor/R rotator/M mixed; T L lurker/P pack/F flex.
  // Badges A AWPer/I IGL/O opener/C closer/S support; - means no verified label.
  const stage1={
    pvision: 'Jame:--:IA HObbit:RF:S FL1T:RF:- zweih:AL:C xiELO:MP:O',
    liquid: 'EliGE:RP:O NAF-FLY:AL:C JT:RP:I malbsMd:AF:S Jorko:--:A',
    faze_clan: 'Twistzz:RP:I frozen:RL:C jcobbb:RP:O Neityu:AF:S JBOEN:--:A',
    ninjas_in_pyjamas: 'sjuush:AL:C stavn:--:A Krimbo:RF:I adamb:MF:S xKacpersky:RP:O',
    heroic: 'Brollan:RL:S susp:AP:O Chr1zN:RP:I nilo:RL:C MartinezSa:--:A',
    '9z_globant': 'dgt:RL:C max:AP:I history:--:A luchov:RP:O HUASOPEEK:AL:S',
    '100_thieves': 'rain:AL:C dev1ce:--:A Gizmy:RP:I sirah:MF:S poiii:RF:O',
    eternal_fire: 'regali:--:A jottAAA:RL:C soulfly:AL:S Kvem:RP:O MisteM:MP:I',
    gosh: 's1mple:--:A Magisk:AP:I mzinho:AL:S Senzu:RP:O asap:RL:C',
    m80: 'slaxz-:--:A s1n:MP:I Swisher:RL:- JBa:AL:S Lake:RP:O',
    dendele: 'gafolo:RP:I koala:AL:C maxxkor:--:A rdnzao:RF:S doc:RP:O',
    wildcard: 'HexT:AL:C Cxzi:RP:O reck:AL:S nEMANHA:RP:I fr3nd:--:A',
    imperial_esports: 'VINI:RP:I chelo:AP:O decenty:RL:C noway:AL:S saadzin:--:A',
    flyquest: 'jks:AL:C INS:RF:S aliStair:--:IA Vexite:RP:O nettik:AP:-',
    lynn_vision_gaming: 'westmelon:RP:I z4KR:--:A Starry:RP:O EmiliaQAQ:AL:S C4LLM3SU3:AL:C',
    chinggis_warriors: 'sk0R:RP:O ROUX:AL:S cool4st:--:A fury5k:RP:I tikuak:AL:C'
  };
  for(const [team,row] of Object.entries(stage1))for(const record of row.split(' ')){
    const [handle,sides,badge]=record.split(':');
    const ctPosition={A:'anchor',R:'rotator',M:'mixed'}[sides[0]]||null;
    const tPosition={L:'lurker',P:'pack',F:'flex'}[sides[1]]||null;
    const labels=Array.from(badge).map(x=>({A:'awp',I:'igl',O:'opener',C:'closer',S:'support'})[x]).filter(Boolean);
    const role=labels.includes('awp')?'awp':labels.includes('igl')?'igl':tPosition==='lurker'?'lurk':
      labels.includes('support')?'support':labels.includes('opener')?'opener':ctPosition==='anchor'?'anchor':'flex';
    const pref={...neutral};
    if(labels.includes('awp'))Object.assign(pref,weights.awp);
    if(ctPosition==='anchor'){pref.anchor=10;pref.reserve=-5;}
    if(ctPosition==='rotator')pref.reserve=7;
    if(tPosition==='lurker'){pref.lurk=12;pref.entry=-3;}
    // Pack/Flex are not a bombsite entry label. Preserve the observed Opener
    // category but don't force entry from an early-duel statistic.
    if(labels.includes('support')||handle==='VINI'){pref.buy='utility';pref.support=tPosition==='lurker'?2:8;}
    profiles.set(team+'/'+handle.toLowerCase(),Object.freeze({team,handle,role,source:refs.stage1,
      ctPosition,tPosition,labels:Object.freeze(labels),...pref}));
  }
  // Same-lineup testimony and event observations. Lower confidence means smaller
  // map-role preferences, never a performance or fragging modifier.
  const researched=[
    ['fut_esports','dziugss','ctAnchor','https://www.hltv.org/news/45285/xfl0ud-i-think-this-team-can-reach-top-five-in-the-long-term','direct',{}],
    ['fut_esports','xfl0ud','secondVoice','https://www.hltv.org/news/45476/krabeni-pens-contract-extension-with-fut','direct',{}],
    ['the_one','BELCHONOKK','opening','https://www.hltv.org/news/45632/belchonokk-i-feel-much-more-comfortable-now-in-parivision-we-had-high-expectations','direct',{}],
    ['astralis','ryu','lurk','https://www.hltv.org/news/46088/neo-on-finding-a-fifth-for-singapore-full-chaos','direct',{anchor:0}],
    ['astralis','Staehr','secondVoice','https://www.hltv.org/news/46112/siuhy-now-im-able-to-lead-the-team-in-a-way-where-i-know-that-i-can-be-very-effective','direct',{}],
    ['mouz','PR','lateSupport','https://www.hltv.org/news/45527/torzsi-on-mouzs-new-structure-xertion-and-sycrone-want-the-best-out-of-me','partial',{}],
    ['furia','YEKINDAR','secondVoice','https://www.hltv.org/news/45997/kscerato-we-need-to-be-humble-and-go-to-the-major-with-the-mentality-that-we-need-to-show-our-best','partial',{reserve:0}],
    ['aurora_gaming','Jimpphat','ctAnchor','https://www.hltv.org/news/45624/ash-on-wicadia-he-pays-so-much-attention-in-prep-now-im-blown-away-as-a-guy-that-wasnt-throwing-any-grenades-he-knows-them-all-now','direct',{}],
    ['aurora_gaming','Wicadia','utilityFlex','https://www.hltv.org/news/45624/ash-on-wicadia-he-pays-so-much-attention-in-prep-now-im-blown-away-as-a-guy-that-wasnt-throwing-any-grenades-he-knows-them-all-now','direct',{}],
    ['aurora_gaming','XANTARES','secondVoice','https://www.hltv.org/news/45624/ash-on-wicadia-he-pays-so-much-attention-in-prep-now-im-blown-away-as-a-guy-that-wasnt-throwing-any-grenades-he-knows-them-all-now','direct',{support:0}],
    ['bb_team','Boombl4','igl','https://www.hltv.org/news/45636/boombl4-on-veto-mind-games-we-were-16-4-on-dust2-and-its-0-maps-played-last-3-months','direct',{}],
    ['spirit','magixx','igl','https://www.hltv.org/news/43475/magixx-and-zont1x-return-to-spirit-roster-as-chopper-and-zweih-are-benched','direct',{}],
    ['falcons','NiKo','extremity','https://www.hltv.org/news/46217/why-falcons-failed-to-recapture-the-cologne-magic-in-singapore','event',{}],
    ['falcons','TeSeS','ctAnchor','https://www.hltv.org/news/42338/zonic-disappointed-but-you-can-see-a-change-of-roles-a-new-player-even-if-hes-doing-amazing','partial',{anchor:5,reserve:-2}],
    ['falcons','kyousuke','opening','https://www.hltv.org/news/42338/zonic-disappointed-but-you-can-see-a-change-of-roles-a-new-player-even-if-hes-doing-amazing','partial',{entry:3}],
    ['legacy','ksloks','ctAnchor','https://www.hltv.org/news/46194/dumau-on-missing-playoffs-it-was-a-very-big-deal-personally-its-like-the-second-step-to-be-a-major-champion-but-i-believe-one-day-i-will-make-it','direct',{anchor:7,support:4}],
    ['legacy','dumau','opening','https://www.hltv.org/news/46194/dumau-on-missing-playoffs-it-was-a-very-big-deal-personally-its-like-the-second-step-to-be-a-major-champion-but-i-believe-one-day-i-will-make-it','direct',{}]
  ];
  for(const [team,handle,role,source,confidence,bias] of researched){
    profiles.set(team+'/'+handle.toLowerCase(),Object.freeze({team,handle,role,source,confidence,...neutral,...weights[role],...bias}));
  }
  return Object.freeze({get:(team,handle)=>typeof handle==='string'?profiles.get(team+'/'+handle.toLowerCase())||null:null,
    profiles:Object.freeze([...profiles.values()])});
})();
