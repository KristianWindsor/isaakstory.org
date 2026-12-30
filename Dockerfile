FROM php:8.3-cli-alpine

WORKDIR /app

COPY multiplayer/ multiplayer/
COPY website/ website/
COPY research/dossiers/places/img/zion-lutheran-cemetery-aerial-2022.jpg research/dossiers/places/img/
COPY research/sources/dakota/img/eureka-sanborn-fire-insurance-maps-1893-1921/*.jpg research/sources/dakota/img/eureka-sanborn-fire-insurance-maps-1893-1921/
COPY research/sources/dakota/img/eureka-aerial-photograph-2025/*.jpg research/sources/dakota/img/eureka-aerial-photograph-2025/
COPY research/sources/dakota/img/eureka-south-dakota-northwestern-miller-1900/*.jpg research/sources/dakota/img/eureka-south-dakota-northwestern-miller-1900/
COPY research/sources/dakota/img/eureka-views/*.jpg research/sources/dakota/img/eureka-views/
COPY research/sources/dakota/img/eureka-1887-1937/p011-edward-isaak.jpg \
     research/sources/dakota/img/eureka-1887-1937/p011-richard-henry-isaak.jpg \
     research/sources/dakota/img/eureka-1887-1937/p011-theodore-isaak.jpg \
     research/sources/dakota/img/eureka-1887-1937/p012-golden-jubilee-organization.jpg \
     research/sources/dakota/img/eureka-1887-1937/p016-fred-schamber.jpg \
     research/sources/dakota/img/eureka-1887-1937/p022-main-street-west.jpg \
     research/sources/dakota/img/eureka-1887-1937/p030-august-schumacher.jpg \
     research/sources/dakota/img/eureka-1887-1937/p034-straub-store.jpg \
     research/sources/dakota/img/eureka-1887-1937/p071-knickerbocker-hotel.jpg \
     research/sources/dakota/img/eureka-1887-1937/p097-johann-harr.jpg \
     research/sources/dakota/img/eureka-1887-1937/p113-bank-of-eureka.jpg \
     research/sources/dakota/img/eureka-1887-1937/p113-roller-mill.jpg \
     research/sources/dakota/img/eureka-1887-1937/p129-john-keim.jpg \
     research/sources/dakota/img/eureka-1887-1937/p143-jacob-keim.jpg \
     research/sources/dakota/img/eureka-1887-1937/p157-fred-netzer.jpg \
     research/sources/dakota/img/eureka-1887-1937/p193-first-lutheran.jpg \
     research/sources/dakota/img/eureka-1887-1937/p195-pioneer-zion.jpg \
     research/sources/dakota/img/eureka-1887-1937/p197-lutheran-ladies-aid.jpg \
     research/sources/dakota/img/eureka-1887-1937/p199-reformed-church.jpg \
     research/sources/dakota/img/eureka-1887-1937/p200-baptist-church.jpg \
     research/sources/dakota/img/eureka-1887-1937/p203-congregational-church.jpg \
     research/sources/dakota/img/eureka-1887-1937/p204-catholic-church.jpg \
     research/sources/dakota/img/eureka-1887-1937/p208-hospital-auxiliary.jpg \
     research/sources/dakota/img/eureka-1887-1937/p210-american-legion-auxiliary.jpg \
     research/sources/dakota/img/eureka-1887-1937/p245-eureka-lake.jpg \
     research/sources/dakota/img/eureka-1887-1937/

# A process sends one file at a time, so with a single one a slow download would hold up every other visitor
ENV PHP_CLI_SERVER_WORKERS=4

# By default PHP shows its errors to the visitor, with status 200, and logs nothing
CMD ["php", "-d", "display_errors=0", "-d", "log_errors=1", "-S", "0.0.0.0:8000", "-t", "website", "website/index.php"]
