# Public data

Made by `node tools/list.mjs --data > docs/DATA.md`. All of it is off until you turn on **Live world data**, each source can be turned off on its own, and only sources a running saver or card needs are asked. No key or account is needed for any of them. Requests carry no name, address or location of yours; the service sees your internet address, as any website does.

| Source | From | Asked at most every | Address | Used by |
| --- | --- | --- | --- | --- |
| Space station position | wheretheiss.at | 20 seconds | api.wheretheiss.at | Right Now, Overhead<br>Planet at a Glance |
| People in space | ISS APIs by corquaid | 12 hours | corquaid.github.io | Right Now, Overhead<br>Planet at a Glance |
| Bright satellites | CelesTrak | 8 hours | celestrak.org | Right Now, Overhead<br>Everything Up There |
| Navigation satellites | CelesTrak | 24 hours | celestrak.org | Everything Up There |
| Deep Space Network | NASA / JPL | 30 seconds | eyes.nasa.gov | Long Distance Calls |
| Space weather | NOAA SWPC | 10 minutes | services.swpc.noaa.gov | Weather From the Sun<br>Aurora Tonight<br>Planet at a Glance |
| Aurora forecast | NOAA SWPC | 30 minutes | services.swpc.noaa.gov | Aurora Tonight |
| Asteroids passing by | NASA / JPL | 6 hours | ssd-api.jpl.nasa.gov | Close Shaves<br>Planet at a Glance |
| Fireballs in the atmosphere | NASA / JPL | 24 hours | ssd-api.jpl.nasa.gov | Fireballs |
| Known planets of other stars | NASA Exoplanet Archive | 7 days | exoplanetarchive.ipac.caltech.edu | Other Worlds |
| Rocket launches | The Space Devs | 30 minutes | ll.thespacedevs.com | Next Off the Pad<br>Planet at a Glance |
| Earth from a million miles | NASA EPIC / DSCOVR | 6 hours | epic.gsfc.nasa.gov | The Whole Earth |
| NASA pictures | NASA | 12 hours | images-api.nasa.gov | From the NASA Archive |
| The Sun, minutes ago | NASA SDO | 15 minutes | sdo.gsfc.nasa.gov | The Sun, Minutes Ago |
| Weather satellite pictures | NOAA GOES | 15 minutes | cdn.star.nesdis.noaa.gov | The Whole Earth |
| Cleveland Museum of Art | Cleveland Museum of Art, CC0 | 24 hours | openaccess-api.clevelandart.org | After Closing Time |
| Plants and animals just seen | iNaturalist, CC0 and CC BY photos | 15 minutes | api.inaturalist.org | Just Spotted |
| Earthquakes, last day | USGS | 5 minutes | earthquake.usgs.gov | The Ground Today<br>Planet at a Glance |
| Storms, fires and ice | NASA EONET | 2 hours | eonet.gsfc.nasa.gov | Open Cases<br>Planet at a Glance |
| Volcano alerts | USGS | 2 hours | volcanoes.usgs.gov | Open Cases |
| Wind and temperature worldwide | Open-Meteo | 3 hours | api.open-meteo.com | Where the Wind Is<br>Planet at a Glance |
| Air quality in 24 cities | Open-Meteo / CAMS | 60 minutes | air-quality-api.open-meteo.com | What They Are Breathing<br>Planet at a Glance |
| Ocean buoys | NOAA NDBC | 30 minutes | www.ndbc.noaa.gov | Buoys Reporting |
| Tides | NOAA CO-OPS | 6 hours | api.tidesandcurrents.noaa.gov | High Water |
| California river gauges | USGS | 60 minutes | waterservices.usgs.gov | Every River at Once |
| Aircraft | The OpenSky Network | 2 minutes | opensky-network.org | Traffic Overhead |
| Trains in Finland | Fintraffic / digitraffic.fi, CC BY 4.0 | 30 seconds | rata.digitraffic.fi | Every Train in Finland |
| Ships in the Baltic | Fintraffic / digitraffic.fi, CC BY 4.0 | 2 minutes | meri.digitraffic.fi | Ships in the Dark |
| New York bike docks | CityBikes | 5 minutes | api.citybik.es | Twenty Thousand Bikes<br>Planet at a Glance |
| What is powering Britain | NESO Carbon Intensity API | 30 minutes | api.carbonintensity.org.uk | Keeping the Lights On<br>Planet at a Glance |
| Wikipedia edits | Wikimedia | 25 seconds | en.wikipedia.org | Someone Is Editing<br>Planet at a Glance |
| On this day | Wikipedia, CC BY-SA | 12 hours | en.wikipedia.org | This Same Date |

Samples in `web/engine/samples.js` and `web/samples` are saved answers from the same places, shown and labelled as samples while live data is off. NASA, NOAA and USGS material is in the public domain. The paintings are CC0 from the Cleveland Museum of Art. Train and ship positions are from Fintraffic, digitraffic.fi, under CC BY 4.0. Wikipedia text appears only live, under CC BY-SA, with its source named on screen. None of these organisations are involved in or endorse Afterglow.
