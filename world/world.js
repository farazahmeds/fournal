/* ---------- THE WORLD TOUR ON A YEAR'S GOALS ----------
   Loaded only when a page of yearly goals opens (Goals in index.html). Every goal is one leg of a
   trip round the world: tick it and the traveller goes on to the next country, half a goal is half
   the way. The route is a loop through every part of the world, cut in as many legs as there are
   goals; it ends where it began.
     World.view(box, api) -> {draw, stop, done(j), go}    api: see Goals
     World.flag(code) -> a small flag as html
   What is kept, inside the year in zgoals: T = {s:"lon,lat" the start, w:'w' westward, who: the
   traveller, O:{k:"lon,lat"} stops picked by hand, V:{k:{p,at,w}} places already reached (they stay
   where they were when goals are added; w = the way there), off: folded away for good}.
   The map is a grid of 240 by 113 squares (1.5 by 1.25 degrees, from 84 north), each with its country.
   Made from Natural Earth (world-atlas, ISC) and flag-icons (MIT), see LICENSE.txt here. */
const World = (() => {
  const W = 240, H = 113, DX = 1.5, DY = 1.25, TOP = 84, LAT = H * DY;
  const CODES = 'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CK CL CM CN CO CR CU CV CW CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GG GH GL GM GN GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PR PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TL TM TN TO TR TT TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE ZA ZM ZW'.split(' ');
  const NAMES = 'Andorra|United Arab Emirates|Afghanistan|Antigua and Barbuda|Anguilla|Albania|Armenia|Angola|Argentina|American Samoa|Austria|Australia|Aruba|Åland Islands|Azerbaijan|Bosnia and Herzegovina|Barbados|Bangladesh|Belgium|Burkina Faso|Bulgaria|Bahrain|Burundi|Benin|Saint Barthélemy|Bermuda|Brunei|Bolivia|Brazil|Bahamas|Bhutan|Botswana|Belarus|Belize|Canada|DR Congo|Central African Republic|Congo|Switzerland|Ivory Coast|Cook Islands|Chile|Cameroon|China|Colombia|Costa Rica|Cuba|Cape Verde|Curaçao|Cyprus|Czechia|Germany|Djibouti|Denmark|Dominica|Dominican Republic|Algeria|Ecuador|Estonia|Egypt|Western Sahara|Eritrea|Spain|Ethiopia|Finland|Fiji|Falkland Islands|Micronesia|Faroe Islands|France|Gabon|United Kingdom|Grenada|Georgia|Guernsey|Ghana|Greenland|Gambia|Guinea|Equatorial Guinea|Greece|Guatemala|Guam|Guinea-Bissau|Guyana|Hong Kong|Honduras|Croatia|Haiti|Hungary|Indonesia|Ireland|Israel|Isle of Man|India|Iraq|Iran|Iceland|Italy|Jersey|Jamaica|Jordan|Japan|Kenya|Kyrgyzstan|Cambodia|Kiribati|Comoros|Saint Kitts and Nevis|North Korea|South Korea|Kuwait|Cayman Islands|Kazakhstan|Laos|Lebanon|Saint Lucia|Liechtenstein|Sri Lanka|Liberia|Lesotho|Lithuania|Luxembourg|Latvia|Libya|Morocco|Monaco|Moldova|Montenegro|Saint Martin|Madagascar|Marshall Islands|North Macedonia|Mali|Myanmar|Mongolia|Macau|Northern Mariana Islands|Mauritania|Montserrat|Malta|Mauritius|Maldives|Malawi|Mexico|Malaysia|Mozambique|Namibia|New Caledonia|Niger|Norfolk Island|Nigeria|Nicaragua|Netherlands|Norway|Nepal|Nauru|Niue|New Zealand|Oman|Panama|Peru|French Polynesia|Papua New Guinea|Philippines|Pakistan|Poland|Saint Pierre and Miquelon|Puerto Rico|Palestine|Portugal|Palau|Paraguay|Qatar|Romania|Serbia|Russia|Rwanda|Saudi Arabia|Solomon Islands|Seychelles|Sudan|Sweden|Singapore|Saint Helena|Slovenia|Slovakia|Sierra Leone|San Marino|Senegal|Somalia|Suriname|South Sudan|São Tomé and Príncipe|El Salvador|Sint Maarten|Syria|Eswatini|Turks and Caicos Islands|Chad|Togo|Thailand|Tajikistan|Timor-Leste|Turkmenistan|Tunisia|Tonga|Turkey|Trinidad and Tobago|Taiwan|Tanzania|Ukraine|Uganda|United States|Uruguay|Uzbekistan|Vatican City|Saint Vincent|Venezuela|British Virgin Islands|US Virgin Islands|Vietnam|Vanuatu|Wallis and Futuna|Samoa|Kosovo|Yemen|South Africa|Zambia|Zimbabwe'.split('|');
  const POS = [[121,33],[156,48],[164,40],[78,53],[77,52],[133,34],[149,34],[131,77],[76,95],[6,78],[129,29],[209,87],[73,57],[133,19],[151,34],[131,31],[80,56],[180,48],[123,26],[118,57],[136,32],[153,46],[139,70],[121,59],[78,52],[76,41],[196,63],[76,80],[84,75],[67,47],[180,45],[135,84],[138,24],[60,53],[51,20],[135,69],[133,61],[130,67],[125,29],[116,61],[13,84],[72,95],[128,62],[189,37],[71,64],[63,59],[67,49],[104,55],[74,57],[142,39],[130,27],[126,26],[148,57],[126,22],[79,54],[72,52],[121,44],[67,68],[137,20],[139,46],[111,47],[145,54],[117,34],[146,60],[137,15],[238,81],[80,108],[225,61],[115,17],[121,29],[127,67],[118,24],[78,57],[149,33],[118,27],[119,60],[92,7],[109,56],[112,58],[126,65],[135,35],[59,54],[216,56],[110,57],[80,63],[196,49],[62,55],[130,31],[71,52],[132,29],[196,67],[114,24],[143,42],[116,23],[173,48],[149,40],[156,41],[107,15],[128,32],[119,27],[68,52],[144,42],[211,37],[145,66],[169,34],[189,57],[15,65],[148,76],[79,53],[204,35],[205,38],[151,43],[65,51],[164,28],[189,52],[143,40],[79,56],[127,29],[173,61],[113,62],[138,90],[135,22],[124,27],[136,21],[132,45],[114,43],[124,32],[138,29],[132,33],[77,53],[151,82],[234,61],[134,33],[117,53],[184,50],[188,29],[195,49],[217,55],[113,50],[78,54],[129,38],[158,83],[169,63],[142,77],[51,48],[196,64],[143,81],[131,84],[230,84],[126,53],[231,90],[125,59],[63,56],[123,25],[129,14],[175,44],[231,67],[6,82],[233,102],[157,50],[66,60],[70,74],[20,81],[216,72],[200,54],[166,43],[132,25],[82,29],[75,52],[143,41],[114,35],[209,61],[81,85],[154,47],[136,30],[133,31],[186,17],[140,68],[149,47],[226,74],[156,70],[139,54],[131,16],[189,66],[116,79],[129,30],[132,28],[112,60],[128,32],[110,55],[150,63],[82,63],[140,61],[124,67],[60,56],[76,52],[145,39],[141,88],[72,49],[132,54],[120,60],[187,55],[167,36],[203,74],[159,35],[126,39],[3,84],[143,36],[79,58],[200,48],[143,72],[140,27],[141,66],[53,35],[82,93],[162,33],[128,33],[79,57],[75,61],[76,53],[76,54],[190,52],[231,79],[1,78],[5,78],[133,32],[151,54],[136,90],[138,77],[139,82]];
  const RLE = '011R2QC013516J0012QQ012-16K2QZ00e5Y30035Y400L5Y3011l16H0032QW00J4sB00h5Y6011Y16200316400116200116C0022QY00L4s800p5Y4011Q16300D1620011690052QZ00M4s200X5Y100L5Y5011M16H0011660011640082Q10032QS00q5Y600G5YF00G5Y400-16100516300716100116200116800F2QP00o5Y300H5YI00H5Y20055Y100v16700416200216300116400116800E2QN00n5Y30095Y10065YQ0025Y40085Y100z16E00216600216B00C2QM00n5Y30095Ye0075Y700K5Y100C6i600M16A00516200216E00A2QM00T4s500F5Y30065Y-00D5Y100B6iF16200216A00216B00116600316C0082QM00R4s62214s15Y200H5Y40025Z140015Y50015Y20076iH16I0011670021670011640031670082QI00R4s35k32245Y70035Y20025YG0015Z1B0066iF16e0031610011680052QE00V4s25k52245Y80015YJ0015Z1E0016iI16c0061650011630052QC00834700H4s25k62245Y30035Z1U0035Y20046iH16d0031690082Q800C34600G4s25k50022245Z1a0066i10046iF16Y0031610011610061650092Q700E34100H4s35k50012275Z1Z0096iH16W00616100316400216200B2Q500N2A10074s55k40022265Z1X00D6iG16V00B16600E2Q400V4s55k40022255Z1L0055Y600H6i60016i10066i216T00B16600216200j4s55k50S10012211s35Z1K0045Y300O6i400A6i316R00A16A00c2G20064s20015k50031s35Z1C00C5Y300P6i20016i100B6i316T00816A00a2G40071i10015k30033u55Z1A00B5Y500N6i200H6i216U00516C00a2G30061i35k20043q33u11225Z1800C5Y400M6i200J6i216W00216F00W2u12G12y12G30061e11i11e10025E25Y23q21245YN3a45Yi00C5Y400h16100116X00116G00U2u30012G30034q21e45E71265YJ3aB5YT1O25YD0085Y300l16W00116G00U2u30012G40024q21e55E61255YJ3aD5YR1O45YC0085Y200n16k00116100Y2G42C10c21e51c15E66e75YA3a65Y23aF5Y94G35YC1O55Y90015Y100x16f00216100216300Y2M13812C43s11e31c45s15E26eB5Y53aR5Y14GD5Y34G31O85Y80015Y100z1616iK16J00316500W2C81e40M25s46e34016e75Y53aQ1O24GI1OA5Y601106iQ16E0055G116200X2C61E33i10M32q45U34026e55Y73aP1O44GI1OB5Y30015Y200z6iR1696i216500d2C63645q12m35W15U56e10016e15Y20015Y80023aK1O64GG1OC5Y301116iS1656i516300f2C63630012m20W25W25U50025Y10025Y70023a36m33aD1OA4GB1OE5Y30033E200z6iS1636i500f1-52C53-10023615w10022m10W17415W10g40075Y60023a36m63aB1OA4GA1OE5Y20043E300y6iS1616i700f1-70210042C10016o13610024210C14A10g40036W10052K35Y10033a26m16Q26m43a33I61OF4G31OF3S10063E10013E100z6iZ00g5M21-50053610023630010C14A12Y26WC0E10U30026Q66m43a16m23I41OW3S30063E200-6iY00h5M11-50053620033610022Y30016WD0E10U20026Q76m36M33I11OV0011O23S20083E200_6iW00i5M11-500A3610032Y20016WC3240036Q86m16M51OT0043S23U10073E101106iW00i5M11-40051o26S10023610042Y30016W96A13023240023246Q30626M10626M21OW0023U20053E301116iV00k3y10031o56S20024Q100C6W10016A430232B6Q10665C31OT0043U30033E401116iU00l3y31o66S200F1a10016A330332A0685C12-31OS0043U20013E601146iQ00l3y51o66S300F3e16A23053290675C22-41OS0053E401184Y26iM00A0q100b3y41o86S13w30033w40065K13C23063280665C42-21OT0063E1011A4Y86iG00l3y41o96S13w50013w41u62w13C15c33043290645C42-41OS011I4Y10014Y66i14Y16i80026i300l3y21oB3wB1u63C15c53023W10013280635C52-54u11OR011I4Y96i30096i100k3y21oD3wA1u65cA0013285C62-64u31O52-21OH011J4Y10014Y86i100A6i200i3y31oD3wA1u60015c90023275C42-A4u30-22-34E21OE011L4Y10014Y800A6i200h3y24M11w14M21oB3wA1u60015c90i10030413235C62-C0a12-34E31OE011L4Y20014Y700C0y100g3y11w14M44C11oA3wA1u70015c95S10010420075C22-C0a32-14E21OE0016a1011L4Y10024Y600s3y21w14M44C21oA3w91u70025c90425020062-E0a22-14E41OC0026a1011O4Y60091U40046E100a3y11w14M54C41o64i46G23w51u80015cB5030062-D0a34E51O16y31O44I12i1011T4Y50054Y20061U200d4M74C51o44i56G43w35i80015cB5020082-B0034E63c26y30011O100-6i100X4Y60034Y30033Y10052o11m200Z4M74C61o24i66G65i90025c95030092-90054E46K13c36y10021O1011X4YB0063A10022o11m20015I16810A10o100U4M74C74i76G65iA0015c676250300A2-80074E26K23c36y10095A1011S4Y62a114100F6u14410813Q100T4M74C74i76G65i91y10025c176650200C2-60084E36K43c16y10085A2011T4Y10014Y22a22k300C6w10014O11k100T5y24M54C74i76G65i81y300176700E2-50094E10014E16K43c20085A1011X2a32k34o100d1W10035y44C70e14i96G65i91y300176500G2-500B4E16K43c26y10075A200F4K1011I6624o300E3g10Y100S2S15y24C50e44i24m14i56G65i92041y176200J2-400B4E16K23K46y10075A300D2c1011L4o20090Q11Y10032I16q100T2e22U34C30e54m86G55i82051g100L2-300C4E20013K36y20095A2011Z1S10061Q26s30026s10016Y100U2U54C10e22O26I10m24m61M16G55i66215i12055-10015-400G2-300C4E10033K16y20095A3011Z1S20025210011Q26s800W2U15u12U21G32O26I10m14m71M16G41A25i16215i26232065-500H2-23k100B6K20036y100B5A2011a1S15241Q36s800V5u22U21G32O26I10m14m61M26G21A46262095-300H2-10013k100B6K200F5A2011e1Q56s62g200V3m21G42O26I10m14m61M21A76262085-200K3k200B6K100E5A40045O100F28100848101191Q76s42g360200T3m21G32O30024m31M41A86252085-200Y4a20084a20045A1011e1Q76s40w12g16032C200S3m11G10084m21M41A31811A21836243G12055-300H4U100E2s20014a20070s14a2011j1Q76s20w32g26022C10w100e1M41A11C11896g23G55-400X2s10014a20064a22s200u3M100p1Q86s20w32g26010w400d2W22E11C31896g23G45-400Y2s34a10054a32s20062s1011b1q11Q50wE00d2E41C21886g33G45-200b2s35m10022s70012s30022s1011T1q10061q41Q30wF00a6410012E41C21886g33G45-200b2s40032s50072s10012s200M4w1011A1q45411Q30wG00a2E41C11895a16c23G500d2s40022s50012s30062s20012s1011U1q35440wL00X2E11C31885a16c53G200e2s40022s50012s30032s20012s6581011R1q25450wM00W1C31890k16c63G10095g100V2s30082s30072s5583004581011K5450wQ00V18C6c600h2s200A2s100A2s2584001582011L5450wQ00V0G31896c600i2s500H2s2585004581011J5440wQ00W0G61856c600k2s500F2s2585011O5440wQ00W0G61847A26c600p2s30026O100A5810035820065e1011H5450w20u10wK00X0G61847A34W16c400t2s100G581011O5460u30wI00Y0G77A11827A34W14c40013O100w0O2011a5450u40wH00X0G87A31817A24W14c400546100s0O40030O200P7010037210K100-5450u60wE00Y0G77A74W24c300546200o0O10010O50030O2011U5440u60wE00M5o100B0G77A54c34W14c300446300n0O80030O300E6-1011F5430u70wD00Y0G77A47C34c500246400n0OB0010O300M24100K56100p5411K10u80wC00Y4e50G21027A17C44c300446400m0OH00K2410074y101121K10u80wC00Y4e61037C54c200546400m0OH011V1K10u55Q20wC00a4e51047C44c10064640054S100d0OL00O6U10091I100x1K10u45Q30wC00a4e51057C24c300546300j0ON00A4g1011I1K20I45Q40w900b4e41067824c300546300i0OP011S1K20I55Q30w600f4e31057834c300546300h0OQ011S1K10I75Q30w400g4e31047844c100846100j0OQ011R1K10I75Q20I10w400g4e37811017866C100s0OQ011Q1K20I90w500g4e378900s0OR011P1K10I90w500i7873o178200t0OQ0094k1011G1K10I90w500i7873o178200u0OP011Q1K10I86k30w200k78800v0OP011Q1K10I86k30w100l78700w0O60060OC011R1K10I86k300m78500y0O30010O10080OB011R1K10I901210OA00E4-1011B1K20I901230O700G4-1011A1K20I901230O700G4-301181K10I8012S4-301181K10I7012U4-101191K10I5012B0O300F4-301191K20I5012C0O200F4-2011A1K20I5012R4-3011B1K20I4012R4-3011C1K20I3012T4-1011D1K20I4013f1K20I4013h1K10I3013i1K20I2005262013b1K40I1013i1K30I2013j1K3016K'; /* runs of squares: country number, length */
  /* the loop, eastward, with a word of welcome */
  const RING = 'GB:Hello NL:Hallo BE:Bonjour DE:Guten_Tag DK:Hej NO:Hei SE:Hej FI:Moi EE:Tere LV:Sveiki LT:Labas PL:Cześć CZ:Ahoj AT:Servus CH:Grüezi FR:Bonjour ES:Hola PT:Olá MA:Salam DZ:Salam TN:Aslema IT:Ciao HR:Bok HU:Szia RO:Bună BG:Zdravei GR:Yassas TR:Merhaba EG:Ahlan SD:Salam ET:Selam KE:Jambo TZ:Mambo MZ:Olá ZA:Sawubona MG:Salama SA:Marhaba AE:Marhaba IR:Salam TM:Salam UZ:Salom KZ:Salem KG:Salam PK:Salam IN:Namaste LK:Ayubowan NP:Namaste BT:Kuzu_zangpo MM:Mingalaba TH:Sawasdee KH:Suosdei VN:Xin_chào MY:Selamat_datang ID:Halo AU:G’day NZ:Kia_ora FJ:Bula PG:Gude PH:Kumusta CN:Nǐ_hǎo MN:Sain_uu RU:Privet KR:Annyeong JP:Konnichiwa CA:Hello US:Howdy MX:Hola GT:Hola CU:Hola JM:Wah_gwaan CR:Pura_vida PA:Hola CO:Hola EC:Hola PE:Hola BO:Hola CL:Hola AR:Hola UY:Hola PY:Mbaʼéichapa BR:Oi NG:Hello GH:Akwaaba ML:I_ni_ce SN:Nanga_def IE:Dia_duit IS:Halló'.split(' ').map(x => x.split(':'));
  const HI = Object.fromEntries(RING.map(([c, h]) => [c, h.replace(/_/g, ' ')])); Object.assign(HI, {GL:'Aluu', UA:'Pryvit', RS:'Zdravo', SK:'Ahoj', SI:'Živjo', VE:'Hola', DO:'Hola', HN:'Hola', NI:'Hola', SV:'Hola', AL:'Tungjatjeta', AM:'Barev', GE:'Gamarjoba', AZ:'Salam', IL:'Shalom', BD:'Assalamu alaikum', LA:'Sabaidee', TW:'Nǐ hǎo', RW:'Muraho', UG:'Oli otya', ZW:'Mhoro', BW:'Dumela', WS:'Talofa', TO:'Malo e lelei', PF:'Ia ora na', MT:'Bongu', LU:'Moien'});
  const mod = (a, n) => (a % n + n) % n, esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'})[c]);

  /* ---- the grid ---- */
  const B = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_', G = new Uint8Array(W * H);
  { const v = i => B.indexOf(RLE[i]); let at = 0; for (let i = 0; i < RLE.length;) { const t = v(i) * 64 + v(i + 1); let n; if (t & 1) { n = v(i + 2) * 64 + v(i + 3); i += 4; } else { n = v(i + 2); i += 3; } G.fill(t >> 1, at, at += n); } }
  const IX = new Map(CODES.map((c, i) => [c, i])), name = c => NAMES[IX.get(c)] || '';
  const lonOf = q => (q + .5) * DX - 180, latOf = r => TOP - (r + .5) * DY;
  const spot = (q, r) => ({lon:lonOf(q), lat:latOf(r), c:CODES[G[r * W + q] - 1]});
  const placeOf = c => { const [q, r] = POS[IX.get(c)]; return {...spot(q, r), c}; };
  /* the nearest piece of land, at most max squares away */
  function near(lon, lat, max = 400) {
    const q0 = mod(Math.floor((lon + 180) / DX), W), r0 = Math.max(0, Math.min(H - 1, Math.floor((TOP - lat) / DY))); let best = null, bd = max * max + .1;
    if (G[r0 * W + q0]) return spot(q0, r0);
    for (let r = 0; r < H; r++) { const dr = r - r0; if (dr * dr > bd) continue; for (let q = 0; q < W; q++) if (G[r * W + q]) { let dq = Math.abs(q - q0); dq = Math.min(dq, W - dq); const e = dq * dq + dr * dr; if (e < bd) { bd = e; best = [q, r]; } } }
    return best && spot(...best);
  }
  const land = (lon, lat) => { const r = Math.floor((TOP - lat) / DY); return r >= 0 && r < H && !!G[r * W + mod(Math.floor((lon + 180) / DX), W)]; };
  const put = p => p.lon.toFixed(1) + ',' + p.lat.toFixed(1), take = s => { const [a, b] = String(s || '').split(',').map(Number); return s && isFinite(a) && isFinite(b) ? near(a, b) : null; };
  const km = (a, b) => { const R = Math.PI / 180, x = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(x))); };

  /* ---- the route: n goals, prog of them done (3.5 = three and a half) ---- */
  function plan(T, n, prog) {
    const home = take(T.s); if (!home) return null; n = Math.max(1, n);
    let L = RING.map(([c]) => placeOf(c)), i = L.findIndex(p => p.c === home.c);
    if (i >= 0) L = [...L.slice(i + 1), ...L.slice(0, i)];
    else { i = L.reduce((b, p, j) => km(p, home) < km(L[b], home) ? j : b, 0); L = [...L.slice(i), ...L.slice(0, i)]; }
    if (T.w === 'w') L.reverse();
    const cum = []; let D = 0, last = home; for (const p of L) { D += km(last, p); cum.push(D); last = p; } D += km(last, home);
    const V = T.V || {}, O = T.O || {}, r = Math.min(n, Math.floor(prog + 1e-6)), stops = [home], way = [[]]; let m = 0, from = 0, idx = -1;
    while (m < r && m + 1 < n && V[m + 1] && take(V[m + 1].p)) { m++; const v = V[m]; stops.push({...take(v.p), at:v.at}); way.push(String(v.w || '').split(';').map(take).filter(Boolean));
      const j = O[m] ? -1 : L.findIndex((p, x) => x > idx && p.c === stops[m].c); if (j >= 0) { idx = j; from = cum[j]; } else { from = Math.max(from, D * m / n); while (idx + 1 < L.length && cum[idx + 1] <= from) idx++; } }
    /* what is still to come, spread evenly over the rest of the loop. With few goals there are places in between, so the line still goes round the whole world */
    const q = Math.ceil(12 / n), count = (n - m) * q - 1, P = [];
    if (count <= L.length - 1 - idx) { let prev = idx; for (let j = 1; j <= count; j++) { const t = from + (D - from) * j / (count + 1), max = L.length - 1 - (count - j); let b = prev + 1; while (b < max && Math.abs(cum[b + 1] - t) <= Math.abs(cum[b] - t)) b++; P.push(L[b]); prev = b; } }
    else for (let j = 1; j <= count; j++) { const t = from + (D - from) * j / (count + 1); let b = 0; while (b < L.length && cum[b] < t) b++; const A = b ? L[b - 1] : home, Z = L[b] || home, a0 = b ? cum[b - 1] : 0, z0 = b < L.length ? cum[b] : D; P.push(near(...Object.values(along(A, Z, (t - a0) / Math.max(1, z0 - a0))))); }
    for (let k = m + 1; k <= n; k++) { const a = (k - m - 1) * q, o = k < n && take(O[k]); stops.push(k === n ? home : o ? {...o, own:1} : P[a + q - 1]); way.push(o ? [] : P.slice(a, a + q - 1)); }
    const legs = [null]; let total = 0; for (let k = 1; k <= n; k++) { const pts = [stops[k - 1], ...way[k], stops[k]], d = pts.slice(1).map((p, x) => km(pts[x], p)), s = d.reduce((a, b) => a + b, 0); legs.push({pts, d, km:s}); total += s; }
    return {home, stops, way, legs, n, r, total, prog:Math.min(n, prog)};
  }
  /* a place on the way from a to b: the short way round, in a slight bow */
  function along(a, b, t) { const dl = mod(b.lon - a.lon + 180, 360) - 180, dy = b.lat - a.lat, bow = Math.min(7, Math.hypot(dl, dy) * .07); return {lon:mod(a.lon + dl * t + 180, 360) - 180, lat:Math.min(82, a.lat + dy * t + bow * 4 * t * (1 - t))}; }
  function at(R, g) {
    if (g >= R.n) return {...R.home, back:0}; const k = Math.floor(g + 1e-9), L = R.legs[k + 1]; let d = (g - k) * L.km, i = 0; while (i < L.d.length - 1 && d > L.d[i]) d -= L.d[i++];
    const a = L.pts[i], b = L.pts[i + 1], t = L.d[i] ? Math.max(0, Math.min(1, d / L.d[i])) : 0; return {...along(a, b, t), back:mod(b.lon - a.lon + 180, 360) < 180 ? 1 : 0};
  }
  const kmTo = (R, g) => { let s = 0; for (let k = 1; k <= R.n; k++) s += R.legs[k].km * Math.max(0, Math.min(1, g - k + 1)); return s; };

  /* ---- the travellers ---- */
  /* the one with two sticks and a loaded cart: too wide for the grid of Pix (20 by 20), so drawn here on 40 by 24, looking right, three frames as there */
  const CW = 40, CH = 24, INK = '#17181c'; let cart = '', hull = '';
  function sheet(w, h, n, draw) {
    const cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = w * n; cv.height = h;
    for (let f = 0; f < n; f++) { const g = new Array(w * h).fill(''), at = (i, j) => i >= 0 && j >= 0 && i < w && j < h && g[j * w + i]; draw((a, b, c, d, col) => { for (let j = Math.max(0, b); j < Math.min(h, b + d); j++) for (let i = Math.max(0, a); i < Math.min(w, a + c); i++) g[j * w + i] = col; }, f);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = at(i, j) || ((at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1)) && INK); if (c) { x.fillStyle = c; x.fillRect(f * w + i, j, 1, 1); } } }
    return cv.toDataURL();
  }
  const wander = () => cart || (cart = sheet(CW, CH, 3, (R, f) => {
    const y = f === 2 ? -1 : 0;
    /* the cart: one big wheel, an orange tray up to the hips, the load strapped on it */
    R(4, 14, 5, 1, '#33363c'); R(3, 15, 7, 6, '#33363c'); R(4, 21, 5, 1, '#33363c'); R(4, 16, 5, 4, '#7d848c'); R(6, 17, 1, 2, '#33363c'); if (f) { R(f === 1 ? 4 : 6, f === 1 ? 17 : 16, f === 1 ? 5 : 1, f === 1 ? 1 : 4, '#c3c9cf'); } else { R(5, 17, 1, 1, '#c3c9cf'); R(7, 18, 1, 1, '#c3c9cf'); }
    for (let i = 0; i < 17; i++) R(4 + i, 14 - Math.round(i * .2), 1, 2, i < 13 ? '#e8702a' : '#4a4e55');
    R(3, 10, 5, 4, '#8a6a42'); R(3, 12, 5, 1, '#4b3a26');
    R(8, 7, 5, 3, '#f3f3ef'); R(8, 10, 5, 3, '#cf3a30'); R(10, 8, 2, 1, '#e4584c'); R(13, 9, 3, 3, '#d23b32'); R(14, 8, 1, 1, '#f2c53a'); R(16, 8, 3, 2, '#f0803a'); R(16, 10, 3, 1, '#efefe9');
    for (let i = 0; i < 6; i++) R(1 + i, 5 + (i >> 1), 1, 1, '#f2cb3c'); R(1, 5, 1, 1, '#2b2d33'); for (let i = 0; i < 6; i++) R(i, 8 + (i >> 1), 1, 1, '#9b6f40');
    /* jeans and boots */
    if (f === 1) { R(21, 16, 3, 5, '#2f5d96'); R(19, 19, 3, 2, '#2f5d96'); R(18, 21, 4, 2, '#7a4a2a'); R(25, 16, 3, 3, '#4a7fc0'); R(26, 18, 3, 3, '#4a7fc0'); R(26, 21, 4, 2, '#8b5632'); }
    else { R(22, 16, 3, 5, '#2f5d96'); R(25, 16, 3, 5, '#4a7fc0'); R(22, 21, 3, 2, '#7a4a2a'); R(25, 21, 4, 2, '#8b5632'); }
    /* pack on a frame, vest, tan sleeve */
    R(18, 8 + y, 4, 7, '#2a2c32'); R(19, 9 + y, 2, 1, '#aab0b7'); R(22, 8 + y, 6, 8 - y, '#3a3d45'); R(24, 9 + y, 3, 4, '#d9b27c'); R(26, 12 + y, 4, 2, '#d9b27c'); R(30, 12 + y, 2, 2, '#c49a6c');
    /* head and hat */
    R(22, 4 + y, 6, 4, '#eeb98c'); R(22, 4 + y, 2, 3, '#6b4428'); R(26, 5 + y, 1, 2, INK); R(20, 3 + y, 11, 1, '#24262c'); R(22, 1 + y, 6, 2, '#24262c'); R(23, 0 + y + (y ? 1 : 0), 4, 1, '#24262c'); R(22, 2 + y, 6, 1, '#4a4e57');
    /* two sticks */
    const s = f === 1 ? [30, 34] : f === 2 ? [31, 32] : [30, 33]; for (let j = 0; j < 10; j++) { R(Math.round(31 + (s[0] - 31) * j / 9), 13 + j, 1, 1, '#4d525a'); R(Math.round(31 + (s[1] - 31) * j / 9), 13 + j, 1, 1, '#747b85'); }
  }));
  const boat = () => hull || (hull = sheet(30, 9, 1, R => { R(2, 2, 26, 2, '#c98a4b'); R(3, 4, 24, 2, '#a2683a'); R(5, 6, 20, 1, '#7c4c2a'); R(1, 7, 4, 1, '#d7ecf5'); R(9, 7, 5, 1, '#d7ecf5'); R(18, 7, 4, 1, '#d7ecf5'); R(25, 7, 4, 1, '#d7ecf5'); }));
  const COL = '#c9553b';
  function trav(who, own) { return who === 'own' && own ? {u:own, w:20, h:20, own:1, n:'You'} : who && who !== 'cart' && Pix.has(who) ? {u:Pix.src(who, COL), w:20, h:20, n:Pix.name(who)} : {u:wander(), w:CW, h:CH, n:'Wanderer'}; }
  const pic = (t, c = '') => '<span class="wtr' + (t.own ? ' own' : '') + (c ? ' ' + c : '') + '" style="--w:' + t.w + ';--h:' + t.h + ';--u:url(' + t.u + ')"><i></i></span>';
  const flag = (c, x = '') => { const i = IX.get(c); return i == null ? '' : '<span class="wfl ' + x + '" style="--x:' + i % 16 + ';--y:' + (i >> 4) + '" role="img" aria-label="' + esc(NAMES[i]) + '"></span>'; };

  /* ---- colours of the map ---- */
  const SAND = new Set('EG LY DZ MR ML NE TD SD SA YE OM AE QA KW IQ IR TM UZ NA EH DJ JO SO AF AU'.split(' ')), WOOD = new Set('BR CD CG GA CM GQ CF ID MY PG CO VE GY SR GF PE EC LA KH VN TH MM PH PA CR NI LR CI SL'.split(' '));
  const SKIN = {
    dark:{sea:['#1d3044','#1b2d40'], land:['#4f7550','#587f57','#48694a'], sand:['#a08a5b','#aa9364','#947f53'], wood:['#3f6b45','#47764c','#38603f'], ice:['#a9b8c0','#b6c3ca','#9aabb4'], been:['#d99a3c','#e5a748','#cb8d32'], dots:'#f4efe0', done:'#ffce6a', rim:'#14212f'},
    light:{sea:['#b9d5df','#b3d0db'], land:['#93b77c','#9cbf85','#88ac72'], sand:['#dfc78d','#e6cf98','#d6bd82'], wood:['#72a368','#7bab70','#69985f'], ice:['#f3f6f6','#ffffff','#e6ecee'], been:['#e79b3a','#efa748','#db8e2e'], dots:'#3b3024', done:'#b2451f', rim:'#8fb3c0'}};
  const SET = CODES.map(c => SAND.has(c) ? 'sand' : WOOD.has(c) ? 'wood' : c === 'GL' ? 'ice' : 'land');

  /* ================= the panel over the goals ================= */
  function view(box, api) {
    box.innerHTML = '<div class="whd"><button class="wfo" data-w="fold" aria-label="Fold the world tour"><svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg></button><b data-w="fold">World tour</b><span class="wst"></span></div><div class="wbar"><i></i></div>'
      + '<div class="win"><div class="wask" hidden></div><div class="wsc"><div class="wmap"><canvas></canvas><div class="wov"></div><div class="wtip" hidden></div></div></div><div class="wft"></div></div>';
    const q = s => box.querySelector(s), sc = q('.wsc'), map = q('.wmap'), cv = q('canvas'), ov = q('.wov'), tip = q('.wtip'), ask = q('.wask'), still = matchMedia('(prefers-reduced-motion:reduce)');
    let R = null, S = null, shown = null, raf = 0, pick = null, zoom = 1, sig = '', bubT = 0, dead = false, dragged = 0;
    const T = () => S.T, N = n => Math.round(n).toLocaleString('en-US'), stop = () => { dead = true; cancelAnimationFrame(raf); clearTimeout(bubT); clearTimeout(pipT); ro.disconnect(); if (api.seat()) api.seat().removeEventListener('scroll', peek); };
    const pos = p => 'left:' + ((p.lon + 180) / 3.6).toFixed(3) + '%;top:' + ((TOP - p.lat) / LAT * 100).toFixed(3) + '%';

    function draw() {
      if (dead) return; S = api.state(); R = plan(T(), S.n, S.prog); if (!R && !pick) startPick();
      if (R && pick && pick.first) endPick();
      box.classList.toggle('shut', !!S.shut); box.classList.toggle('noway', !R); q('.wfo').setAttribute('aria-expanded', !S.shut);
      /* places reached are written down, so they stay when goals are added later */
      if (R && S.n) { const V = {}; for (let k = 1; k <= Math.min(R.r, R.n - 1); k++) if (!((T().V || {})[k] || {}).p) V[k] = {p:put(R.stops[k]), at:Date.now(), w:R.way[k].map(put).join(';')}; if (Object.keys(V).length) { Object.assign(T().V = T().V || {}, V); api.keep({V}); } }
      const all = S.n && R && R.prog >= S.n - 1e-6;
      if (shown == null && R) { const x = api.last(); shown = x == null || !(x <= S.n) ? S.prog : x; if (S.n) api.seen(S.prog); }
      else if (R && S.n) api.seen(S.prog);
      head(all); foot(all); if (S.shut) { shown = S.prog; return; }
      marks(); paint(); if (R) { place(shown); if (Math.abs(shown - R.prog) > 1e-4) walk(); }
      const key = String(!!R); if (key !== sig) { sig = key; centre(); }
    }
    function head(all) {
      const d = R && S.n ? kmTo(R, S.prog) : 0, left = R ? R.total - d : 0;
      q('.wst').innerHTML = !S.n ? 'Add a goal and it becomes a stop on the way' : '<span><b>' + S.done + '</b> of ' + S.n + ' goals</span>' + (R ? '<span><b>' + N(d) + '</b> km done</span>' + (all ? '' : '<span>' + N(left) + ' km and ' + (S.n - S.done) + (S.n - S.done === 1 ? ' goal' : ' goals') + ' to go</span>') : '');
      q('.wbar i').style.width = (S.n ? S.prog / S.n * 100 : 0) + '%';
    }
    function foot(all) {
      const f = q('.wft'); if (!R) { f.innerHTML = ''; return; }
      const k = R.r + 1, s = R.stops[Math.min(k, R.n)], L = R.legs[Math.min(k, R.n)], part = S.prog - R.r, seen = new Set(R.stops.slice(1, R.r + 1).map(p => p.c)).size;
      f.innerHTML = '<span class="wnx">' + (!S.n ? flag(R.home.c) + ' Ready to leave from ' + esc(name(R.home.c)) : all ? flag(R.home.c) + ' <b>World tour complete.</b> ' + N(R.total) + ' km, ' + seen + (seen === 1 ? ' country' : ' countries') + ', and home again in ' + esc(name(R.home.c)) + '.' : 'Next goal: ' + flag(s.c) + ' <b>' + (k >= R.n ? 'home, ' : '') + esc(name(s.c)) + '</b> <span class="wdm">' + N(L.km * (1 - part)) + ' km away</span>') + '</span>'
        + '<span class="wbs"><button data-w="who">Traveller</button><button data-w="route">Route</button>' + (R.r ? '<button data-w="pass">Passport <b>' + Math.min(R.r, R.n) + '</b></button>' : '') + '<button data-w="zoom" title="Zoom" aria-label="Zoom"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.500 4.500M11 8.500v5M8.500 11h5"/></svg></button></span>';
    }
    /* flags, one for each goal; the last one is home */
    function marks() {
      let h = ''; if (R) {
        const small = S.n > 26 ? ' sm' : '', real = S.n > 0;
        for (let k = 1; real && k < R.n; k++) { const p = R.stops[k], been = k <= R.r; h += '<button class="wmk' + small + (been ? ' been' : k === R.r + 1 ? ' next' : '') + (p.own ? ' own' : '') + '" data-k="' + k + '" style="' + pos(p) + ';z-index:' + Math.round(90 - p.lat) + '" aria-label="Goal ' + k + ': ' + esc(name(p.c)) + '">' + flag(p.c) + '</button>'; }
        h += '<button class="wmk home' + (real && R.r >= R.n ? ' been' : '') + '" data-k="0" style="' + pos(R.home) + ';z-index:' + Math.round(91 - R.home.lat) + '" aria-label="Start and finish: ' + esc(name(R.home.c)) + '">' + flag(R.home.c) + '</button>';
        const t = trav(S.who, S.own); h += '<div class="wme' + (t.own ? ' mine' : '') + '" aria-hidden="true">' + pic(t) + '<img class="wbt" src="' + boat() + '" alt=""><div class="wbb" hidden></div></div>'; }
      const old = q('.wbb'), say = old && !old.hidden && old.innerHTML; ov.innerHTML = h; if (say && q('.wbb')) { q('.wbb').innerHTML = say; q('.wbb').hidden = false; }
    }
    function place(g, step) {
      const me = q('.wme'); if (!me || !R) return; const p = at(R, S.n ? g : 0); me.style.left = ((p.lon + 180) / 3.6) + '%'; me.style.top = ((TOP - p.lat) / LAT * 100) + '%'; me.dataset.p = p.lon.toFixed(1) + ',' + p.lat.toFixed(1);
      me.classList.toggle('left', !!p.back && g < R.n); me.classList.toggle('sea', !land(p.lon, p.lat)); me.dataset.f = step == null ? 0 : 1 + step % 2;
      me.classList.toggle('lo', p.lat > 45); me.dataset.s = p.lon < -110 ? 'l' : p.lon > 110 ? 'r' : ''; return p;
    }
    /* he goes to where the goals have brought him, never faster than the eye can follow */
    function walk() {
      cancelAnimationFrame(raf); const a = shown, b = R.prog, on = b > a; if (still.matches || document.hidden) { shown = b; place(b); arrived(a, b); return; }
      if (on) peep(true); const ms = Math.min(9000, 1100 + Math.abs(b - a) * (on ? 1900 : 700)); let t0 = 0, said = Math.floor(a + 1e-6);
      const tick = t => { if (dead || !R) return; t0 = t0 || t; const u = Math.min(1, (t - t0) / ms), e = u < .5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2; shown = a + (b - a) * e; const p = place(shown, Math.floor((t - t0) / 170)); if (box.classList.contains('pip') || zoom > 1 || sc.scrollWidth > sc.clientWidth + 2) follow(p);
        const k = Math.floor(shown + 1e-6); if (on && k > said) { said = k; if (u < 1) hello(k); }
        if (u < 1) raf = requestAnimationFrame(tick); else { shown = b; place(b); arrived(a, b); } };
      raf = requestAnimationFrame(tick);
    }
    /* the map is scrolled out of sight: a small window in the corner shows the walk */
    let pipT = 0;
    function peep(show) {
      clearTimeout(pipT); const w = q('.win'); if (!show) { if (!box.classList.contains('pip')) return; box.classList.remove('pip'); w.style.minHeight = ''; setTimeout(centre); return; }
      if (!box.classList.contains('pip')) { const r = sc.getBoundingClientRect(), v = api.seat().getBoundingClientRect(), see = Math.min(r.bottom, v.bottom) - Math.max(r.top, v.top); if (see > r.height * .45) return; w.style.minHeight = w.offsetHeight + 'px'; box.classList.add('pip'); }
    }
    const peek = () => { if (!box.classList.contains('pip')) return; const r = q('.win').getBoundingClientRect(), v = api.seat().getBoundingClientRect(); if (Math.min(r.bottom, v.bottom) - Math.max(r.top, v.top) > Math.min(r.height, v.height) * .5) peep(false); }; api.seat().addEventListener('scroll', peek, {passive:true});
    function arrived(a, b) { if (box.classList.contains('pip')) { clearTimeout(pipT); pipT = setTimeout(() => peep(false), 4200); } const k = Math.floor(b + 1e-6); if (b > a && k > Math.floor(a + 1e-6)) { hello(k); if (S.n && k >= S.n) party(); } }
    function hello(k) {
      const e = q('.wbb'), p = R.stops[Math.min(k, R.n)]; if (!e || !p) return; e.innerHTML = k >= R.n ? '<b>Home!</b> Round the whole world.' : '<b>' + esc(HI[p.c] || 'Hello') + '!</b> ' + flag(p.c) + ' ' + esc(name(p.c)); e.hidden = false;
      const m = q('.wmk[data-k="' + (k >= R.n ? 0 : k) + '"]'); if (m) { m.classList.remove('hop'); void m.offsetWidth; m.classList.add('hop'); }
      clearTimeout(bubT); bubT = setTimeout(() => { const x = q('.wbb'); if (x) x.hidden = true; }, k >= R.n ? 9000 : 5200);
    }
    function party() { if (still.matches) return; const c = document.createElement('div'); c.className = 'wcf'; c.innerHTML = Array.from({length:90}, (_, i) => '<i style="--l:' + (i * 37 % 100) + '%;--d:' + (i * 53 % 160) / 100 + 's;--t:' + (2.2 + i * 29 % 20 / 10) + 's;--k:var(--k' + i % 5 + ')"></i>').join(''); map.append(c); setTimeout(() => c.remove(), 6500); }

    /* ---- the picture ---- */
    let drawn = '';
    function paint() {
      const w = map.clientWidth; if (!w) return; const say = [w, devicePixelRatio, api.light(), S.n && R ? R.prog : 0, S.n > 0, R && R.stops.map(put).join(), R && R.way.map(x => x.length)].join('|'); if (say === drawn) return; drawn = say; const dpr = Math.min(3, devicePixelRatio || 1), X = Math.round(w * dpr), Y = Math.round(X * H / W), c = X / W; cv.width = X; cv.height = Y; map.style.height = (Y / dpr) + 'px';
      const x = cv.getContext('2d'), C = SKIN[api.light() ? 'light' : 'dark'], gap = c >= 5 ? Math.max(1, Math.round(c * .12)) : 0, been = new Set(); if (R && S.n) { been.add(R.home.c); for (let k = 1; k <= R.r; k++) been.add(R.stops[k].c); }
      x.fillStyle = C.sea[0]; x.fillRect(0, 0, X, Y);
      for (let r = 0; r < H; r++) { const y0 = Math.round(r * c), y1 = Math.round((r + 1) * c), lat = latOf(r); for (let i = 0; i < W; i++) { const g = G[r * W + i], z = (i * 7919 + r * 104729 + i * r * 31) % 11, x0 = Math.round(i * c), x1 = Math.round((i + 1) * c);
        if (!g) { const by = G[r * W + (i + 1) % W] || G[r * W + (i + W - 1) % W] || (r && G[(r - 1) * W + i]) || (r < H - 1 && G[(r + 1) * W + i]); if (by || z === 3) { x.fillStyle = by ? C.rim : C.sea[1]; x.globalAlpha = by ? .55 : 1; x.fillRect(x0, y0, x1 - x0 - gap, y1 - y0 - gap); x.globalAlpha = 1; } continue; }
        const code = CODES[g - 1], P = been.has(code) ? C.been : lat > 73 ? C.ice : C[SET[g - 1]]; x.fillStyle = P[z < 6 ? 0 : z < 9 ? 1 : 2]; x.fillRect(x0, y0, x1 - x0 - gap, y1 - y0 - gap); } }
      if (!R) return; const g = S.n ? R.prog : 0, u = X / 360, big = Math.max(2 * dpr, c * .62), rest = (6 * dpr + c * .5);
      for (let k = 1; k <= R.n; k++) { const L = R.legs[k]; let left = Math.max(0, Math.min(1, g - k + 1)) * L.km, ph = 0;
        for (let i = 0; i < L.d.length; i++) { const a = L.pts[i], b = L.pts[i + 1], dl = Math.abs(mod(b.lon - a.lon + 180, 360) - 180), len = Math.hypot(dl, b.lat - a.lat) * u, cut = L.d[i] ? Math.min(1, left / L.d[i]) : 0; left -= L.d[i];
          let s = ph; for (; s < len; ) { const t = s / len, p = along(a, b, t), did = t < cut, z = did ? big * 1.05 : big * .85; x.fillStyle = did ? C.done : C.dots; x.globalAlpha = did ? 1 : .8; x.fillRect(Math.round((p.lon + 180) * u - z / 2), Math.round((TOP - p.lat) * u * DX / DY - z / 2), Math.round(z), Math.round(z)); s += did ? z * 1.25 : rest; } ph = s - len; } }
      x.globalAlpha = 1;
    }
    const follow = p => { sc.scrollLeft = (p.lon + 180) / 360 * map.clientWidth - sc.clientWidth / 2; sc.scrollTop = (TOP - p.lat) / LAT * map.clientHeight - sc.clientHeight / 2; };
    const centre = () => { if (R) follow(at(R, S.n ? shown : 0)); else sc.scrollLeft = (map.clientWidth - sc.clientWidth) * .52; };
    let seenW = 0; const ro = new ResizeObserver(() => { const w = map.clientWidth; if (w && w !== seenW) { seenW = w; if (S && !S.shut) { paint(); if (R) place(shown == null ? 0 : shown); } } }); ro.observe(map);
    function setZoom(z) { zoom = z; box.style.setProperty('--z', z); paint(); if (R) place(shown); centre(); }

    /* ---- picking a place ---- */
    function startPick(k) { /* no k: the start */
      pick = {k, first:k == null && !(S && T().s)}; const o = CODES.map((c, i) => [NAMES[i], c]).sort((a, b) => a[0].localeCompare(b[0]));
      ask.innerHTML = '<span>' + (k == null ? pick.first ? '<b>Where does your trip begin?</b> Tap the map, or' : '<b>Move the start.</b> Tap the map, or' : '<b>Stop ' + k + '.</b> Tap a country on the map, or') + '</span><select aria-label="Choose a country"><option value="">choose a country</option>' + o.map(([n, c]) => '<option value="' + c + '">' + esc(n) + '</option>').join('') + '</select>' + (pick.first ? '' : '<button data-w="cancel">Cancel</button>'); ask.hidden = false; box.classList.add('picking');
    }
    function endPick() { pick = null; ask.hidden = true; box.classList.remove('picking'); tip.hidden = true; }
    function chose(p) {
      if (!p) return api.toast('That is open sea. Tap a bit of land.'); const k = pick.k; if (k == null && T().s === put(p)) return endPick();
      if (k == null) { const V = {}, O = {}; for (const i in T().V || {}) V[i] = 0; for (const i in T().O || {}) O[i] = ''; endPick(); shown = null; api.fresh(); sig = ''; api.set({s:put(p), V, O}); api.toast('Starting point: ' + name(p.c) + '.' + (S.n ? '' : ' Every goal you add is a stop on the way.')); }
      else { endPick(); api.set({O:{[k]:put(p)}}); }
    }
    const where = e => { const b = map.getBoundingClientRect(); return {lon:(e.clientX - b.left) / b.width * 360 - 180, lat:TOP - (e.clientY - b.top) / b.height * LAT}; };
    ask.addEventListener('change', e => { if (e.target.value) chose(placeOf(e.target.value)); });
    map.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' && !drag) return; const w = where(e), k = !drag && e.target.closest('.wmk'), p = k ? null : near(w.lon, w.lat, drag || pick ? 5 : 1); if (k) { const i = +k.dataset.k, s = R.stops[i]; show(s, i ? flag(s.c) + ' ' + esc(name(s.c)) + '<small>' + (i <= R.r ? 'goal ' + i + ', reached' : 'goal ' + i) + '</small>' : flag(s.c) + ' ' + esc(name(s.c)) + '<small>start and finish</small>'); } else if (p) show({lon:w.lon, lat:w.lat}, flag(p.c) + ' ' + esc(name(p.c))); else tip.hidden = true; });
    map.addEventListener('pointerleave', () => { if (!drag) tip.hidden = true; });
    function show(p, h) { tip.innerHTML = h; tip.hidden = false; tip.style.left = (p.lon + 180) / 3.6 + '%'; tip.style.top = (TOP - p.lat) / LAT * 100 + '%'; tip.dataset.s = p.lon < -110 ? 'l' : p.lon > 110 ? 'r' : ''; tip.classList.toggle('lo', p.lat > 50); }
    /* a flag that is still to come can be dragged to another country; the start too */
    let drag = null; const may = k => k === 0 || k > R.r;
    ov.addEventListener('pointerdown', e => { const m = e.target.closest('.wmk'); if (!m || pick || e.button || !may(+m.dataset.k)) return; const d = {m, x:e.clientX, y:e.clientY, on:false};
      const mv = v => { if (!d.on && Math.hypot(v.clientX - d.x, v.clientY - d.y) < 6) return; if (!d.on) { d.on = true; drag = d; m.classList.add('drag'); try { m.setPointerCapture(e.pointerId); } catch (x) {} } const w = where(v); m.style.left = (w.lon + 180) / 3.6 + '%'; m.style.top = (TOP - w.lat) / LAT * 100 + '%'; };
      const up = v => { removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); if (!d.on) return; drag = null; dragged = Date.now(); tip.hidden = true; m.classList.remove('drag'); const w = where(v), p = v.type === 'pointerup' && w.lat <= TOP && w.lat >= TOP - LAT && Math.abs(w.lon) <= 180 && near(w.lon, w.lat, 5); if (!p) return marks(), place(shown); const k = +m.dataset.k; if (p.c === R.stops[k].c && k) return marks(), place(shown); pick = {k:k || undefined}; chose(p); };
      addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true); });

    /* ---- buttons ---- */
    function route() {
      const O = T().O || {}, own = Object.keys(O).some(k => O[k]);
      return [{t:'Move the start…', act:() => startPick()}, {t:'Eastward', on:() => T().w !== 'w', act:() => turn('')}, {t:'Westward', on:() => T().w === 'w', act:() => turn('w')}, '-', ...(own ? [{t:'Drop the stops I picked', act:() => { const o = {}; for (const k in O) if (+k > R.r) o[k] = ''; api.set({O:o}); }}] : [{t:'Drag a flag to change a stop', dis:1}]), '-', {t:'Send me past again', act:() => { shown = 0; walk(); }}, {t:'Take the world tour away', act:() => api.away()}];
    }
    function turn(w) { if ((T().w || '') === w) return; const V = {}; for (const k in T().V || {}) if (+k > R.r) V[k] = 0; api.set({w, V}); }
    function stopMenu(k) {
      const s = R.stops[k], out = [{t:(k ? 'Goal ' + k + ': ' : 'Start and finish: ') + name(s.c), dis:1}, ...(k ? [{t:N(R.legs[k].km) + ' km from ' + name(R.stops[k - 1].c), dis:1}] : []), '-'];
      if (!k) out.push({t:'Move the start…', act:() => startPick()}); else if (k > R.r) { out.push({t:'Go somewhere else…', act:() => startPick(k)}); if ((T().O || {})[k]) out.push({t:'Let the route pick', act:() => api.set({O:{[k]:''}})}); } else { const g = api.goal(k); out.push({t:g ? 'Reached with “' + g.slice(0, 40) + '”' : 'Reached', dis:1}); }
      return out;
    }
    function who() {
      const it = [['cart', 'Wanderer'], ...Pix.all.map(k => [k, Pix.name(k)])], now = S.who || 'cart';
      api.panel('Your traveller', '<div class="wpk">' + (S.own ? '<button data-who="own" class="' + (now === 'own' ? 'on' : '') + '" title="Your picture">' + pic(trav('own', S.own), 'big') + '<small>Your own</small></button>' : '') + it.map(([k, t]) => '<button data-who="' + k + '" class="' + (now === k ? 'on' : '') + '" title="' + esc(t) + '">' + pic(trav(k), 'big') + '<small>' + esc(t) + '</small></button>').join('') + '</div><button class="gbt" data-who="+">' + (S.own ? 'Another picture…' : 'Use your own picture…') + '</button>', (e, p) => { const b = e.target.closest('[data-who]'); if (!b) return; if (b.dataset.who === '+') return file.click(); api.setWho(b.dataset.who); for (const x of p.querySelectorAll('[data-who]')) x.classList.toggle('on', x === b); });
    }
    const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/*';
    /* a picture becomes small and square, see-through parts stay */
    file.addEventListener('change', async () => { const f = file.files[0]; file.value = ''; if (!f) return; const u = URL.createObjectURL(f), im = new Image(); try { im.src = u; await im.decode(); const c = document.createElement('canvas'), x = c.getContext('2d'), s = Math.min(im.naturalWidth || 64, im.naturalHeight || 64); let d = ''; for (const z of [64, 48, 32]) { c.width = c.height = z; x.imageSmoothingQuality = 'high'; x.drawImage(im, ((im.naturalWidth || 64) - s) / 2, ((im.naturalHeight || 64) - s) / 2, s, s, 0, 0, z, z); d = c.toDataURL('image/webp', .8); if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/png'); if (d.length < 9000) break; } api.setWho('own', d); who(); } catch (e) { api.toast('That file is not a picture Fournal can read.', 6); } finally { URL.revokeObjectURL(u); } });
    function passport() {
      let h = ''; for (let k = Math.min(R.r, R.n); k >= 1; k--) { const s = R.stops[k], g = api.goal(k); h += '<div class="wsp" style="--r:' + ((k * 37 % 7) - 3) * .6 + 'deg">' + flag(s.c, 'x2') + '<b>' + esc(k === R.n ? 'Home, ' + name(s.c) : name(s.c)) + '</b><small>' + (s.at ? esc(new Date(s.at).toLocaleDateString(undefined, {day:'numeric', month:'short', year:'numeric'})) : 'goal ' + k) + '</small>' + (g ? '<span>' + esc(g) + '</span>' : '') + '</div>'; }
      api.panel('Passport', '<div class="wdm">' + esc(name(R.home.c)) + ' and onward: ' + Math.min(R.r, R.n) + ' of ' + R.n + ' stops, ' + N(kmTo(R, S.prog)) + ' km.</div><div class="wps">' + h + '</div>');
    }
    box.addEventListener('click', e => {
      if (Date.now() - dragged < 400) return; const b = e.target.closest('[data-w]'), m = e.target.closest('.wmk'), a = b && b.dataset.w, z = b && b.getBoundingClientRect();
      if (a === 'fold') return api.fold(!S.shut); if (a === 'cancel') return endPick(); if (a === 'who') return who(); if (a === 'pass') return passport(); if (a === 'zoom') return setZoom(zoom === 1 ? 2 : zoom === 2 ? 3.5 : 1); if (a === 'route') return api.menu(route(), z.left, z.bottom + 4, !e.detail);
      if (pick && e.target.closest('.wmap')) { const w = where(e); return chose(near(w.lon, w.lat, 5)); }
      if (m) { const y = m.getBoundingClientRect(); return api.menu(stopMenu(+m.dataset.k), y.left, y.bottom + 4, !e.detail); }
    });
    ov.addEventListener('contextmenu', e => { const m = e.target.closest('.wmk'); if (!m) return; e.preventDefault(); e.stopPropagation(); api.menu(stopMenu(+m.dataset.k), e.clientX, e.clientY); });
    return {draw, stop, esc:() => { if (pick && !pick.first) { endPick(); return true; } return false; },
      /* the country the k-th finished goal brought him to */
      stopOf:k => R && S.n && k >= 1 && k <= R.r ? {c:R.stops[k].c, n:(k === R.n ? 'home, ' : '') + name(R.stops[k].c)} : null};
  }
  return {view, flag, name, plan, put, take, placeOf, near, codes:CODES, all:() => G.reduce((a, b) => a + (b ? 1 : 0), 0)};
})();
