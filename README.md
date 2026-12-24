# Ponad chmurami

Mapa, która pokazuje, gdzie w górach szczyty wystają ponad chmury i jest szansa na słońce. Obejmuje góry Polski, Czech i Słowacji, prognoza sięga 5 dni.

- **Odpowiedź od razu:** od jakiej wysokości ma być słońce i kiedy trafi się morze chmur.
- **Mapa:** szansa na słońce policzona dla wysokości terenu, z obrazem satelitarnym do porównania.
- **Słupek wysokości i ranking:** które szczyty są nad warstwą chmur, a które w niej.
- **Przekrój:** chmury, inwersja, temperatura i wiatr dla dowolnego miejsca.
- **Wschody i zachody:** godziny, moment zniknięcia Słońca za górami w wybranym miejscu i szansa na kolorowe niebo.
- **Trasa GPX:** eksport z mapy.com pokazany według godziny dojścia do każdego odcinka. Plik nie opuszcza przeglądarki.

## Uruchomienie

```sh
docker compose up -d
```

Aplikacja działa na `http://localhost:8080`. Inny port ustawisz zmienną `APP_PORT`, w pliku `.env` (wzór: `.env.example`) albo w zmiennych stacku. Obraz jest budowany dla `amd64` i `arm64`. Żeby zbudować go lokalnie:

```sh
docker build -t ponad-chmurami .
docker run -d -p 8080:8080 ponad-chmurami
```

Kontener nie potrzebuje wolumenów ani uprawnień roota. Stan sprawdza `/healthz`.

## Klucze API

Żaden klucz nie jest wymagany.

| Zmienna | Do czego służy |
|---|---|
| `MAPY_API_KEY` | Dodaje podkład mapy.com (turystyczny i zimowy). Darmowy klucz: [developer.mapy.com](https://developer.mapy.com/), 250 000 kafelków miesięcznie. |
| `OPEN_METEO_API_KEY` | Tylko dla płatnego planu Open-Meteo. Zostaje w kontenerze, przeglądarka go nie widzi. |

Klucz mapy.com jest widoczny w przeglądarce, bo regulamin nie pozwala przechowywać kafelków na własnym serwerze. W panelu mapy.com ogranicz go do swojego adresu (HTTP referer), np. `chmury.example.com`.

Aplikacja nie ma własnego logowania. Jeśli wystawiasz ją do internetu, zabezpiecz ją na reverse proxy: każdy, kto ma dostęp, zużywa Twój limit zapytań.

## Limity i odświeżanie

Darmowe Open-Meteo pozwala na 600 zapytań na minutę, 5000 na godzinę i 10 000 na dobę z jednego adresu IP, do użytku niekomercyjnego. Zapytanie o wiele zmiennych liczy się jak kilka. Kontener trzyma odpowiedzi przez 30 minut, a przycisk **Odśwież** tę pamięć omija.

## Skąd się bierze procent

Dla każdego modelu (ICON-EU, UKMO Global, ARPEGE Europe, GFS, GEM, ECMWF) aplikacja odczytuje zachmurzenie na kolejnych wysokościach, dopasowuje je do zachmurzenia niskiego i średniego podawanego przez model, a potem sprawdza, ile chmur jest nad danym punktem. Wynik to średnia z włączonych modeli. ECMWF ma połowę wagi, bo jego dane w Open-Meteo mają mało poziomów wysokości.

To oszacowanie, a nie sprawdzone statystycznie prawdopodobieństwo. Granica chmur może się przesunąć o 200–300 m, a cienkie mgły w dolinach modele czasem pomijają. Przed wyjściem sprawdź kamery i ostrzeżenia.

## Kolorowe niebo

Barwy pojawiają się, gdy światło zza horyzontu pada od spodu na chmury wysokie i średnie. Aplikacja sprawdza trzy rzeczy: czy nad wybranym miejscem są takie chmury (najlepiej 30–65% nieba), czy 80, 180 i 300 km w stronę Słońca jest przejaśnienie oraz czy niskie chmury nie zasłaniają widoku na tej wysokości. To reguła przybliżona, nieporównana z rzeczywistymi zachodami. Nie uwzględnia pyłu ani wilgotności.

Godzina „tu Słońce znika” wynika z modelu terenu do 200 km wokół miejsca i może się różnić o kilka minut, bo drobne granie są w nim wygładzone.

## Źródła

Pogoda: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0; DWD, Met Office, Météo-France, NOAA, Environment Canada, ECMWF). Satelita: EUMETSAT. Szczyty i mapa: © autorzy OpenStreetMap (ODbL), OpenTopoMap (CC-BY-SA), Waymarked Trails. Teren: Tilezen/Mapzen. Opcjonalnie: Mapy.com, © Seznam.cz a.s. i inni.
