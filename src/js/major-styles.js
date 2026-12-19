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
    furia:'https://www.hltv.org/news/43208/fallen-falcons-and-vitality-are-coming-for-blood-now-i-think-weve-got-their-respect'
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
    flexIgl:  {buy:'utility',entry:3,support:5,lurk:-1,anchor:0,reserve:6}
  });
  const groups={
    vitality:[['apEX','igl','vitality'],['ZywOo','awp','vitality'],['ropz','lurk','vitality'],['flameZ','entry','vitality'],['mezii','support','vitality']],
    natus_vincere:[['Aleksib','igl','navi'],['b1t','anchor','navi'],['iM','rifle','navi'],['w0nderful','awp','navi'],['makazze','entry','navi']],
    spirit:[['donk','entry','spirit'],['sh1ro','awp','spirit']],
    mouz:[['xelex','entry','mouz'],['torzsi','awp','mouz'],['xertioN','flexIgl','mouzLead']],
    falcons:[['karrigan','frontIgl','falcons'],['m0NESY','awp','falconsAwp']],
    furia:[['molodoy','awp','furia']]
  };
  const profiles=new Map();
  for(const [team,rows] of Object.entries(groups))for(const [handle,role,source] of rows)
    profiles.set(team+'/'+handle.toLowerCase(),Object.freeze({team,handle,role,source:refs[source],...weights[role]}));
  return Object.freeze({get:(team,handle)=>typeof handle==='string'?profiles.get(team+'/'+handle.toLowerCase())||null:null,
    profiles:Object.freeze([...profiles.values()])});
})();
