FROM maven:3.9.9-eclipse-temurin-17 AS build

WORKDIR /workspace
COPY pom.xml .
RUN mvn -B dependency:go-offline
COPY src ./src
RUN mvn -B package -DskipTests

FROM eclipse-temurin:17-jre-jammy AS java-runtime

FROM postgres:17-bookworm
WORKDIR /app
COPY --from=java-runtime /opt/java/openjdk /opt/java/openjdk
ENV JAVA_HOME=/opt/java/openjdk
ENV PATH="${JAVA_HOME}/bin:${PATH}"
ENV PG_DUMP_EXECUTABLE=/usr/lib/postgresql/17/bin/pg_dump
ENV PG_RESTORE_EXECUTABLE=/usr/lib/postgresql/17/bin/pg_restore
RUN pg_dump --version && pg_restore --version
COPY --from=build /workspace/target/skillshub-backend-0.0.1-SNAPSHOT.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=70.0", "-jar", "/app/app.jar"]
