// src/lib/fly/earth/future/cities.ts
// The world's cities as the game knows them in 2185: a compact offline table (name, country, lat, lon, 2185 population in millions - a
// rough projection from today's metro sizes, a game number not a forecast). Every city gets a Launch Dock, and procedural skylines
// (procCity.ts) fill in where map data is missing. Coordinates are city centres to ~0.01°.
export interface City { id: string; name: string; country: string; lat: number; lon: number; pop: number }

const RAW = `Tokyo|Japan|35.68|139.69|38
Delhi|India|28.61|77.21|45
Shanghai|China|31.23|121.47|34
São Paulo|Brazil|-23.55|-46.63|26
Mexico City|Mexico|19.43|-99.13|25
Cairo|Egypt|30.04|31.24|30
Mumbai|India|19.08|72.88|35
Beijing|China|39.90|116.40|28
Dhaka|Bangladesh|23.81|90.41|40
Osaka|Japan|34.69|135.50|17
New York|USA|40.71|-74.01|24
Karachi|Pakistan|24.86|67.01|34
Buenos Aires|Argentina|-34.60|-58.38|18
Chongqing|China|29.56|106.55|20
Istanbul|Turkey|41.01|28.98|22
Kolkata|India|22.57|88.36|25
Manila|Philippines|14.60|120.98|24
Lagos|Nigeria|6.52|3.38|50
Rio de Janeiro|Brazil|-22.91|-43.17|15
Tianjin|China|39.34|117.36|16
Kinshasa|DR Congo|-4.44|15.27|45
Guangzhou|China|23.13|113.26|26
Los Angeles|USA|34.05|-118.24|17
Moscow|Russia|55.76|37.62|15
Shenzhen|China|22.54|114.06|22
Lahore|Pakistan|31.52|74.36|22
Bangalore|India|12.97|77.59|24
Paris|France|48.86|2.35|14
Bogotá|Colombia|4.71|-74.07|14
Jakarta|Indonesia|-6.21|106.85|24
Chennai|India|13.08|80.27|18
Lima|Peru|-12.05|-77.04|15
Bangkok|Thailand|13.76|100.50|18
Seoul|South Korea|37.57|126.98|22
Nagoya|Japan|35.18|136.91|9
Hyderabad|India|17.39|78.49|20
London|United Kingdom|51.51|-0.13|14
Tehran|Iran|35.69|51.39|15
Chicago|USA|41.88|-87.63|10
Chengdu|China|30.57|104.07|18
Nanjing|China|32.06|118.80|11
Wuhan|China|30.59|114.31|14
Ho Chi Minh City|Vietnam|10.82|106.63|14
Luanda|Angola|-8.84|13.23|20
Ahmedabad|India|23.02|72.57|14
Kuala Lumpur|Malaysia|3.14|101.69|13
Xi'an|China|34.34|108.94|14
Hong Kong|China|22.32|114.17|10
Dongguan|China|23.02|113.75|11
Hangzhou|China|30.27|120.16|13
Foshan|China|23.02|113.12|9
Shenyang|China|41.80|123.43|9
Riyadh|Saudi Arabia|24.71|46.68|14
Baghdad|Iraq|33.31|44.37|15
Santiago|Chile|-33.45|-70.67|9
Surat|India|21.17|72.83|12
Madrid|Spain|40.42|-3.70|8
Suzhou|China|31.30|120.59|9
Pune|India|18.52|73.86|11
Harbin|China|45.80|126.53|7
Houston|USA|29.76|-95.37|9
Dallas|USA|32.78|-96.80|10
Toronto|Canada|43.65|-79.38|9
Dar es Salaam|Tanzania|-6.79|39.21|30
Miami|USA|25.76|-80.19|8
Belo Horizonte|Brazil|-19.92|-43.94|8
Singapore|Singapore|1.35|103.82|9
Philadelphia|USA|39.95|-75.17|7
Atlanta|USA|33.75|-84.39|8
Fukuoka|Japan|33.59|130.40|6
Khartoum|Sudan|15.50|32.56|14
Barcelona|Spain|41.39|2.17|7
Johannesburg|South Africa|-26.20|28.05|16
Saint Petersburg|Russia|59.93|30.34|7
Qingdao|China|36.07|120.38|8
Dalian|China|38.91|121.61|7
Washington|USA|38.91|-77.04|7
Yangon|Myanmar|16.84|96.17|12
Alexandria|Egypt|31.20|29.92|9
Jinan|China|36.65|117.00|8
Guadalajara|Mexico|20.66|-103.35|7
Sydney|Australia|-33.87|151.21|7
Melbourne|Australia|-37.81|144.96|7
Abidjan|Ivory Coast|5.36|-4.01|13
Casablanca|Morocco|33.57|-7.59|8
Addis Ababa|Ethiopia|9.03|38.74|20
Nairobi|Kenya|-1.29|36.82|20
Accra|Ghana|5.60|-0.19|11
Kano|Nigeria|12.00|8.52|14
Cape Town|South Africa|-33.92|18.42|7
Durban|South Africa|-29.86|31.03|5
Algiers|Algeria|36.75|3.06|9
Kabul|Afghanistan|34.56|69.21|12
Tashkent|Uzbekistan|41.30|69.24|7
Baku|Azerbaijan|40.41|49.87|5
Tbilisi|Georgia|41.72|44.79|3
Almaty|Kazakhstan|43.24|76.89|4
Kyiv|Ukraine|50.45|30.52|5
Warsaw|Poland|52.23|21.01|4
Berlin|Germany|52.52|13.40|6
Rome|Italy|41.90|12.50|5
Vienna|Austria|48.21|16.37|3
Zürich|Switzerland|47.38|8.54|2
Amsterdam|Netherlands|52.37|4.90|3
Stockholm|Sweden|59.33|18.07|3
Oslo|Norway|59.91|10.75|2
Helsinki|Finland|60.17|24.94|2
Reykjavík|Iceland|64.15|-21.94|1
Dublin|Ireland|53.35|-6.26|3
Lisbon|Portugal|38.72|-9.14|4
Athens|Greece|37.98|23.73|4
Budapest|Hungary|47.50|19.04|3
Prague|Czechia|50.08|14.44|2
Bucharest|Romania|44.43|26.10|3
Belgrade|Serbia|44.79|20.45|2
Tel Aviv|Israel|32.09|34.78|6
Dubai|UAE|25.20|55.27|9
Doha|Qatar|25.29|51.53|4
Jeddah|Saudi Arabia|21.54|39.17|8
Mecca|Saudi Arabia|21.39|39.86|5
Muscat|Oman|23.59|58.41|3
Colombo|Sri Lanka|6.93|79.86|4
Kathmandu|Nepal|27.72|85.32|6
Hanoi|Vietnam|21.03|105.85|12
Phnom Penh|Cambodia|11.56|104.93|5
Taipei|Taiwan|25.03|121.57|8
Ulaanbaatar|Mongolia|47.89|106.91|3
Vladivostok|Russia|43.12|131.89|2
Novosibirsk|Russia|55.03|82.92|3
Perth|Australia|-31.95|115.86|3
Brisbane|Australia|-27.47|153.03|4
Auckland|New Zealand|-36.85|174.76|3
Wellington|New Zealand|-41.29|174.78|1
Honolulu|USA|21.31|-157.86|2
Anchorage|USA|61.22|-149.90|1
San Francisco|USA|37.77|-122.42|8
Seattle|USA|47.61|-122.33|6
Denver|USA|39.74|-104.99|5
Phoenix|USA|33.45|-112.07|7
Las Vegas|USA|36.17|-115.14|4
Boston|USA|42.36|-71.06|6
Montréal|Canada|45.50|-73.57|5
Vancouver|Canada|49.28|-123.12|4
Havana|Cuba|23.11|-82.37|3
Panama City|Panama|8.98|-79.52|3
Caracas|Venezuela|10.48|-66.90|6
Quito|Ecuador|-0.18|-78.47|4
La Paz|Bolivia|-16.50|-68.15|3
Brasília|Brazil|-15.79|-47.88|6
Montevideo|Uruguay|-34.90|-56.16|2
Asunción|Paraguay|-25.26|-57.58|3
Dakar|Senegal|14.72|-17.47|10
Bamako|Mali|12.64|-8.00|10
Kampala|Uganda|0.35|32.58|12
Kigali|Rwanda|-1.95|30.06|4
Maputo|Mozambique|-25.97|32.57|8
Harare|Zimbabwe|-17.83|31.05|5
Lusaka|Zambia|-15.39|28.32|8
Antananarivo|Madagascar|-18.88|47.51|6
Windhoek|Namibia|-22.56|17.08|1
Tunis|Tunisia|36.81|10.18|4
Tripoli|Libya|32.89|13.19|4
Mbabane|Eswatini|-26.31|31.13|1
Mombasa|Kenya|-4.04|39.67|4
Port Moresby|Papua New Guinea|-9.44|147.18|2
Suva|Fiji|-18.14|178.44|1
Papeete|French Polynesia|-17.54|-149.57|1`;

export const CITIES: City[] = RAW.split('\n').map((l) => {
	const [name, country, lat, lon, pop] = l.split('|');
	return { id: 'city-' + name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/-$/, ''), name, country, lat: +lat, lon: +lon, pop: +pop };
});

/** Radius (m) of the built-up area: a 1 M city is ~7 km across, a 40 M megacity ~26 km. */
export const cityRadiusM = (c: City) => 3500 + 3700 * Math.sqrt(c.pop) / 1.0;

/** The city whose built-up area covers a point (the nearest by relative distance), or null in the countryside. */
export function cityAt(latDeg: number, lonDeg: number): { city: City; d: number; k: number } | null {
	let best: { city: City; d: number; k: number } | null = null;
	for (const c of CITIES) {
		const dy = (latDeg - c.lat) * 110574;
		if (Math.abs(dy) > 60000) continue;
		const dx = (lonDeg - c.lon) * 111320 * Math.cos((c.lat * Math.PI) / 180);
		const d = Math.hypot(dx, dy), k = d / cityRadiusM(c);
		if (k < 1 && (!best || k < best.k)) best = { city: c, d, k };
	}
	return best;
}
