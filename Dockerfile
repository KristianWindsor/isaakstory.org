FROM php:8.3-cli-alpine

WORKDIR /app

COPY website/ website/
COPY research/sources/dakota/img/eureka-sanborn-fire-insurance-maps-1893-1921/*.jpg research/sources/dakota/img/eureka-sanborn-fire-insurance-maps-1893-1921/
COPY research/sources/dakota/img/eureka-south-dakota-northwestern-miller-1900/*.jpg research/sources/dakota/img/eureka-south-dakota-northwestern-miller-1900/
COPY research/sources/dakota/img/eureka-views/*.jpg research/sources/dakota/img/eureka-views/

CMD ["php", "-S", "0.0.0.0:8000", "-t", "website", "website/index.php"]
