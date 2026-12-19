/* Bundled English frequency list for the speed reader.
 * The words are ordered from most common to less common (a small, local
 * version of Kairo's english-frequency list). The speed reader holds rare
 * words a little longer and lets very common ones pass a little faster.
 * No network and no external file: one short list that loads with the page. */
window.__EN_FREQ = (
  "the be to of and a in that have i it for not on with he as you do at this " +
  "but his by from they we say her she or an will my one all would there their " +
  "what so up out if about who get which go me when make can like time no just " +
  "him know take people into year your good some could them see other than then " +
  "now look only come its over think also back after use two how our work first " +
  "well way even new want because any these give day most us is was are were " +
  "been has had said did does done being man woman child world life hand part " +
  "place case week company system program question government number night " +
  "point home water room mother area money story fact month lot right study " +
  "book eye job word business issue side kind head house service friend father " +
  "power hour game line end member law car city community name president team " +
  "minute idea kid body information parent face others level office door " +
  "health person art war history party result change morning reason research " +
  "girl guy moment air teacher force education state family student group " +
  "country problem during without again between own under while high school " +
  "small large next early young important few public bad same able always " +
  "never often sometimes together around another much many each every both " +
  "those such through better best worse long great little big old young " +
  "hard easy strong free full open close start stop keep hold turn move live " +
  "play run walk talk read write learn teach help show tell ask answer call " +
  "feel find leave put mean let begin seem need must may might shall should " +
  "add become leave" 
).split(/\s+/).filter(Boolean);
