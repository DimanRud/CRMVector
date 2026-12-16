CREATE TABLE heshe (
    "usID" VARCHAR(128) PRIMARY KEY,
    "prID" VARCHAR(255) NOT NULL
);

INSERT INTO heshe ("usID", "prID") VALUES
    ('admin', 'admin'),
    ('diradmin', 'diradmin'),
    ('atradmin', 'atradmin'),
    ('crdadmin', 'crdadmin'),
    ('rukadmin', 'rukadmin'),
    ('psyadmin', 'psyadmin'),
    ('skladmin', 'skladmin'),
    ('fndadmin', 'fndadmin');
