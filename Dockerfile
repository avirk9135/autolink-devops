# AutoLink web application. Expects dist/ to exist (npm run build).
FROM php:8.3-apache

RUN docker-php-ext-install pdo_mysql \
    && echo "ServerName localhost" >> /etc/apache2/apache2.conf

COPY dist/ /var/www/html/

EXPOSE 80
