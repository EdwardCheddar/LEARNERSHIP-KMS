FROM maven:3.9-eclipse-temurin-25 AS build

WORKDIR /app

COPY backend/pom.xml .
COPY backend/src ./src
COPY index.html ./src/main/resources/static/index.html
COPY assets ./src/main/resources/static/assets
COPY pages ./src/main/resources/static/pages

RUN mvn -B clean package -DskipTests
RUN test -f src/main/resources/static/index.html \
    && test -f src/main/resources/static/assets/styles.css \
    && test -f src/main/resources/static/pages/learner.html \
    && jar tf target/lms-backend-0.0.1-SNAPSHOT.jar | grep -q 'BOOT-INF/classes/static/index.html'

FROM eclipse-temurin:25-jre

WORKDIR /app

COPY --from=build /app/target/lms-backend-0.0.1-SNAPSHOT.jar app.jar

EXPOSE 9090

ENTRYPOINT ["java", "-jar", "app.jar"]
