# Ponad chmurami

Mapa, która pokazuje, gdzie w górach szczyty wystają ponad chmury i jest szansa na słońce, a do tego temperaturę, wiatr i opady na wysokości szczytów. Obejmuje góry Polski, Czech i Słowacji, prognoza sięga 5 dni.

- **Odpowiedź od razu:** od jakiej wysokości ma być słońce i kiedy trafi się morze chmur.
- **Mapa:** szansa na słońce policzona dla wysokości terenu, z obrazem satelitarnym do porównania.
- **Słupek wysokości i ranking:** które szczyty są nad warstwą chmur, a które w niej.
- **Warstwy:** Słońce, Temperatura, Wiatr, Opady i Ogółem. Przełącznik zmienia naraz mapę, dni, godziny, ranking i przekrój.
- **Ogółem:** każda godzina i szczyt ocenione według Twoich limitów, z podanym powodem.
- **Gdzie jechać:** porównanie 12 pasm na 5 dni.
- **Przekrój:** chmury, inwersja, temperatura i wiatr dla dowolnego miejsca.
- **Śnieg:** pokrywa i świeży opad na 24 i 72 godziny dla wybranego miejsca, z każdego modelu osobno.
- **Wschody i zachody:** godziny, moment zniknięcia Słońca za górami w wybranym miejscu i szansa na kolorowe niebo.
- **Panorama:** przycisk na mapie pokazuje ten sam obszar i godzinę z boku: granie, chmury z prognozy i szczyty na skali wysokości. Można patrzeć na południe albo na północ, przesuwać widok i klikać grań.
- **Trasa GPX:** eksport z mapy.com pokazany według godziny dojścia do każdego odcinka. Plik nie opuszcza przeglądarki.
- **Wrocław:** osobna zakładka z pogodą w mieście, opisana [niżej](#wrocław).

## Uruchomienie

```sh
docker compose up -d
```

Aplikacja działa na `http://localhost:8080`. Inny port ustawisz zmienną `APP_PORT`, w pliku `.env` (wzór: `.env.example`) albo w zmiennych stacku. Obraz jest budowany dla `amd64` i `arm64`. Żeby zbudować go lokalnie:

```sh
docker build -t ponad-chmurami .
docker run -d -p 8080:8080 ponad-chmurami
```

Kontener nie potrzebuje uprawnień roota. Stan sprawdza `/healthz`.

### Pamięć w kontenerze

Pobrane prognozy i kafelki terenu leżą w `/var/cache/ponad-chmurami` (najwyżej ok. 1,3 GB). `compose.yaml` podpina tam wolumen `pamiec`, dzięki czemu nie znikają przy aktualizacji obrazu. Wolumen jest opcjonalny. Jeśli zamiast niego podepniesz katalog z hosta, daj do niego prawo zapisu użytkownikowi 101, bo inaczej nginx nie wystartuje.

## Klucze API

Żaden klucz nie jest wymagany.

| Zmienna | Do czego służy |
|---|---|
| `MAPY_API_KEY` | Dodaje podkład mapy.com (turystyczny i zimowy). Darmowy klucz: [developer.mapy.com](https://developer.mapy.com/), 250 000 kafelków miesięcznie. |
| `OPEN_METEO_API_KEY` | Tylko dla płatnego planu Open-Meteo. Zostaje w kontenerze, przeglądarka go nie widzi. |

Klucz mapy.com jest widoczny w przeglądarce, bo regulamin nie pozwala przechowywać kafelków na własnym serwerze. W panelu mapy.com ogranicz go do swojego adresu (HTTP referer), np. `chmury.example.com`.

Aplikacja nie ma własnego logowania. Jeśli wystawiasz ją do internetu, zabezpiecz ją na reverse proxy: każdy, kto ma dostęp, zużywa Twój limit zapytań.

## Ustawienia

Przycisk **Ustawienia** wybiera pasmo i warstwę po otwarciu (na początku: Karkonosze i okolice, Słońce) oraz limity oceny ogólnej. Zamiast pasma można zapisać obecny widok mapy. Ustawienia zostają w przeglądarce, więc na telefonie i komputerze ustawia się je osobno.

## Limity i odświeżanie

Darmowe Open-Meteo pozwala na 600 zapytań na minutę, 5000 na godzinę i 10 000 na dobę z jednego adresu IP, do użytku niekomercyjnego. Zapytanie o wiele zmiennych liczy się jak kilka. Kontener uznaje odpowiedź za świeżą przez godzinę. Starszą (do doby od ostatniego użycia) oddaje od razu, nowszą pobiera w tle, a strona sama ją dociąga po kilku sekundach. Przycisk **Odśwież** tę pamięć omija, chyba że limit jest wyczerpany.

Otwarcie pasma to ok. 180 zapytań, temperatura, wiatr i opady (pobierane dopiero po wybraniu jednej z tych warstw) ok. 110, a porównanie pasm ok. 230. Przy szybkim przeglądaniu kilku pasm można trafić na limit minutowy. Aplikacja czeka wtedy tyle, ile każe Open-Meteo, i sama ponawia pobieranie. Gdy brakuje tylko części modeli, pokazuje prognozę z pozostałych i pisze, których brakuje, bo średnia bez nich potrafi się różnić o kilkanaście punktów.

## Skąd się bierze procent

Dla każdego modelu (ICON-EU, UKMO Global, ARPEGE Europe, GFS, GEM, ECMWF) aplikacja odczytuje zachmurzenie na kolejnych wysokościach, dopasowuje je do zachmurzenia niskiego i średniego podawanego przez model, a potem sprawdza, ile chmur jest nad danym punktem. Wynik to średnia z włączonych modeli. ECMWF ma połowę wagi, bo jego dane w Open-Meteo mają mało poziomów wysokości.

To oszacowanie, a nie sprawdzone statystycznie prawdopodobieństwo. Granica chmur może się przesunąć o 200–300 m, a cienkie mgły w dolinach modele czasem pomijają. Przed wyjściem sprawdź kamery i ostrzeżenia.

## Temperatura, wiatr, opady i ocena ogólna

- **Temperatura i wiatr** pochodzą z poziomów ciśnienia (925, 850 i 700 hPa) sześciu modeli i są przeliczone na wysokość terenu. Przy dnie doliny wiatr przechodzi w prognozę z 10 m. Odczuwalna to standardowy wzór na ochłodzenie wiatrem.
- **Porywów nie ma**, bo modele różnią się w nich kilkukrotnie. Na graniach i przełęczach może wiać mocniej.
- **Opady** modele liczą dla pól 7–25 km, więc sąsiednie szczyty mają podobne wartości. Podział na śnieg i deszcz wynika z temperatury na danej wysokości.
- **Ocena:** „poza limitem”, gdy średnia przekracza limit wiatru, odczuwalnej albo opadów. „Na granicy”, gdy jest go blisko (ponad 80% limitu wiatru, 3°C od limitu odczuwalnej, połowa limitu opadów lub szansa od 50%), gdy co najmniej dwa modele przekraczają limit wiatru albo gdy słońca jest mniej, niż chcesz.
- **Gdzie jechać** ocenia jeden szczyt odniesienia w paśmie i tylko godziny dzienne.

Ocena nie obejmuje burz, porywów, lawin ani stanu szlaków. Komunikaty lawinowe: [TOPR](https://lawiny.topr.pl/), [GOPR](https://lawiny.gopr.pl/), [Słowacja](https://www.laviny.sk/).

## Wrocław

Zakładka `wroclaw.html` korzysta z siedmiu modeli (ICON-D2, ICON-EU, UKMO, ARPEGE, GFS, GEM, ECMWF) i sięga 7 dni.

- **Teraz:** pomiary IMGW z Wrocławia i pył z dwóch stacji GIOŚ. Gdy pomiaru brakuje albo jest stary, widać wartość z prognozy i podpis „z prognozy”. Zachmurzenie zawsze pochodzi z prognozy. Strzałka pokazuje, co się zmieni w ciągu najbliższych 3 godzin. Tendencja pochodzi z prognozy, bo IMGW podaje tylko bieżący pomiar.
- **Kiedy wyjść:** rower, bieganie i spacer według limitów porywów, odczuwalnej, opadów i pyłu. Limity zmienia się w **Ustawieniach**.
- **Godzina po godzinie:** temperatura, odczuwalna, punkt rosy, wilgotność, opady, szansa opadów, zachmurzenie na trzech piętrach, słońce, wiatr, porywy, ciśnienie, widzialność i UV. Zakres wybiera się niezależnie od kafelków dni: przyciskami (24 h, 2, 3 lub 7 dni od teraz), przeciągnięciem pola na pasku tygodnia albo kliknięciem nazwy dnia. Temperatura poniżej zera ma niebieskie tło, a zero znika z osi dopiero wtedy, gdy cały zakres jest cieplejszy niż 10°. Pod wykresami jest tabela z kompletem liczb z tego samego zakresu. Na wykresie opadów prawa oś to wilgotność względna.
- **Zachmurzenie:** przekrój chmur od ziemi do 12 km według jednego modelu, ICON (zapasowo GFS). Średnia wielu modeli rozmywałaby warstwy. Pasek „razem” pod przekrojem to średnia wszystkich modeli, więc czasem się od niego różni. Widzialność podają tylko UKMO i GFS, a UV tylko GFS.
- **Gdzie bliżej słońca:** szansa na słońce we Wrocławiu, na Ślęży, Wielkiej Sowie i Śnieżce, liczona jak na mapie gór. Strona pyta o dokładne miejsce, a mapa uśrednia cztery punkty siatki, więc wyniki mogą się trochę różnić.
- **Powietrze, pyłki i radar:** prognoza CAMS na 4 dni i radar z ostatnich 2 godzin.
- **Mapa synoptyczna:** najnowsza analiza DWD (fronty, ciśnienie, stacje), co 6 godzin. Kropka pokazuje wybrane miejsce. Plik ma prawie 5 MB, więc pobiera się dopiero po przewinięciu do mapy.
- **Skew-T:** pomiar z balonu ze stacji Wrocław (dwa razy na dobę, do 100 km od stacji) albo profil z modelu ICON dla dowolnej godziny i miejsca (zapasowo GFS). Obok są wyliczone: izoterma 0°C, inwersja, podstawa chmur kłębiastych, CAPE, woda w słupie powietrza i wiatr. Cząstka unoszona to średnia z dolnych 500 m.
- **Hodograf i indeksy burzowe:** z tego samego profilu co skew-T. Uskok wiatru, helikalność względem ruchu superkomórki według Bunkersa, CIN, lifted index, K i Total Totals.
- **Wiązka prognoz:** 51 wariantów ECMWF na 14 dni: temperatura na 850 hPa i przy ziemi, opad w dobie i porywy. Strona podaje też, odkąd rozrzut na 850 hPa przekracza 5°.
- **Przekrój czas–wysokość:** temperatura, wiatr i wilgotność od ziemi do 15 km na 7 dni, z modelu ICON (zapasowo GFS).
- **Satelita:** podczerwień, barwy naturalne, mgła i masy powietrza z ostatnich 3 godzin oraz wyładowania z 5 minut. Obrazy przeglądarka pobiera wprost z EUMETSAT, każdy dopiero wtedy, gdy jest potrzebny. Działa tam, gdzie sięga satelita Meteosat.
- **METAR i TAF:** meldunek i prognoza z lotniska Wrocław-Strachowice, w oryginale i po polsku. Dla innych miejsc najbliższe lotnisko do 100 km.
- **Trafność modeli:** porównanie prognoz sprzed doby z pomiarami z ostatnich 30 dni.

### Inne miejsce

**Zmień miejsce** pokazuje tę samą zakładkę dla innego punktu, wybranego po nazwie albo kliknięciem na mapie. Wybór jest doraźny: miejsce siedzi w adresie strony (po znaku `#`), więc można je odświeżyć, zapisać w zakładkach i wysłać, a zakładka **Wrocław** zawsze wraca do Wrocławia.

- Pomiary pochodzą z najbliższej stacji IMGW do 30 km, a trafność modeli z najbliższej stacji z archiwum do 50 km, w obu przypadkach o wysokości różnej najwyżej o 150 m. Gdy takiej nie ma, zostaje sama prognoza bez poprawek.
- Ostrzeżenia dotyczą powiatu, w którym leży miejsce. Poza Polską nie ma ostrzeżeń ani pomiarów.
- Norma temperatury jest tylko dla Wrocławia i okolic.
- Porównanie ze szczytami działa do 120 km od gór Polski, Czech i Słowacji.
- Poza Europą zostają cztery modele globalne. Godziny są podane według czasu na miejscu.

Szukana nazwa trafia do Open-Meteo, a współrzędne klikniętego punktu także do OpenStreetMap (Nominatim) i GUGiK.

### Skąd się biorą liczby

Temperatura, wilgotność i średni wiatr to średnia ważona po odjęciu typowego błędu każdego modelu o danej porze doby. Poprawki liczą się na nowo z ostatnich 30 dni. Na danych od lipca do grudnia 2026 zmniejszyły błąd o ok. 4% dla temperatury, 5% dla wilgotności i 9% dla wiatru, więc to korekta, a nie przełom. Opady, porywy i chmury to zwykła średnia modeli. Pomiary są z lotniska Strachowice, więc w centrum bywa cieplej i słabiej wieje.

Normy temperatury (1991–2020) są w `public/wro-normy.js`. Przelicza je `node narzedzia/normy.mjs`.

## Śnieg

Pokrywę podają ICON-EU, GFS, GEM i ECMWF, a świeży opad wszystkie sześć modeli. Liczby dotyczą pól siatki 7–25 km i potrafią się różnić o kilkadziesiąt centymetrów, dlatego aplikacja pokazuje zakres i każdy model osobno, a nie średnią. Śnieg nie wpływa na ocenę ogólną. Dane są pobierane dopiero po wybraniu miejsca.

## Kolorowe niebo

Barwy pojawiają się, gdy światło zza horyzontu pada od spodu na chmury wysokie i średnie. Aplikacja sprawdza trzy rzeczy: czy nad wybranym miejscem są takie chmury (najlepiej 30–65% nieba), czy 80, 180 i 300 km w stronę Słońca jest przejaśnienie oraz czy niskie chmury nie zasłaniają widoku na tej wysokości. To reguła przybliżona, nieporównana z rzeczywistymi zachodami. Nie uwzględnia pyłu ani wilgotności.

Godzina „tu Słońce znika” wynika z modelu terenu do 200 km wokół miejsca i może się różnić o kilka minut, bo drobne granie są w nim wygładzone.

## Źródła

Pogoda: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0; DWD, Met Office, Météo-France, NOAA, Environment Canada, ECMWF). Satelita: EUMETSAT. Szczyty i mapa: © autorzy OpenStreetMap (ODbL), OpenTopoMap (CC-BY-SA), Waymarked Trails. Teren: Tilezen/Mapzen. Opcjonalnie: Mapy.com, © Seznam.cz a.s. i inni.

Zakładka Wrocław: pomiary i ostrzeżenia z IMGW-PIB (dane zostały przetworzone), pył z GIOŚ, jakość powietrza i pyłki z CAMS przez Open-Meteo, pomiary z przeszłości z [Meteostat](https://meteostat.net/), nazwy miejsc z GeoNames i OpenStreetMap (Nominatim), powiaty z GUGiK, METAR i TAF z [aviationweather.gov](https://aviationweather.gov/), mapa synoptyczna z [Deutscher Wetterdienst](https://www.dwd.de/), satelita i wyładowania z [EUMETSAT](https://view.eumetsat.int/), sondaże z [University of Wyoming](https://weather.uwyo.edu/upperair/sounding.shtml), radar z [RainViewer](https://www.rainviewer.com/) (do użytku osobistego i edukacyjnego).
