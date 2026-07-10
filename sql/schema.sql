-- sql/schema.sql
-- Reference schema for ByteMyBit. This mirrors the columns the app queries
-- (inferred from the original PHP, which didn't ship a schema file).
-- If you already have a production database from the PHP version, you
-- likely don't need this — just point DB_* in .env at it. Column-name
-- casing doesn't matter to MySQL/MariaDB (identifiers are matched
-- case-insensitively), so your existing tables should work as-is.

CREATE TABLE IF NOT EXISTS cpu (
  NAME             VARCHAR(100) PRIMARY KEY,
  RELEASE_DATE     VARCHAR(20),
  NO_OF_CORES      INT,
  NO_OF_THREADS    INT,
  FABRICATION      INT,
  INSTRUCTION_SET  INT,
  CACHE            INT,
  MAX_TDP          INT,
  BASE_FREQUENCY   DECIMAL(4,2),
  MAX_FREQUENCY    DECIMAL(4,2),
  PRICE            DECIMAL(10,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS gpu (
  NAME          VARCHAR(100) PRIMARY KEY,
  ARCHITECTURE  VARCHAR(50),
  VARIANT       VARCHAR(50),
  LAUNCH_DATE   VARCHAR(20),
  TDP           INT,
  FABRICATION   INT,
  M_SIZE        INT,
  M_BANDWIDTH   INT,
  M_TYPE        VARCHAR(20),
  PRICE         DECIMAL(10,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS motherboard (
  NAME          VARCHAR(100) PRIMARY KEY,
  PRICE         DECIMAL(10,2) NOT NULL,
  RELEASE_YEAR  INT,
  SIZE          VARCHAR(20),
  SOCKETS       VARCHAR(20) NOT NULL,
  CHIPSET       VARCHAR(30),
  M_PROTOCOL    VARCHAR(20) NOT NULL,
  M_FREQUENCY   INT,
  M_CAPACITY    INT,
  M_CHANNELS    INT
);

CREATE TABLE IF NOT EXISTS ram (
  NAME       VARCHAR(100) PRIMARY KEY,
  PRICE      DECIMAL(10,2) NOT NULL,
  MEMORY     INT,
  AGE        INT,
  FREQUENCY  INT,
  LATENCY    INT,
  PROTOCOL   VARCHAR(20) NOT NULL
);

CREATE TABLE IF NOT EXISTS ssd (
  NAME         VARCHAR(100) PRIMARY KEY,
  STORAGE      INT,
  PRICE        DECIMAL(10,2) NOT NULL,
  AGE          INT,
  READ_SPEED   INT,
  WRITE_SPEED  INT
);

CREATE TABLE IF NOT EXISTS psu (
  NAME    VARCHAR(100) PRIMARY KEY,
  PRICE   DECIMAL(10,2) NOT NULL,
  POWER   INT NOT NULL,
  RATING  VARCHAR(20)
);

CREATE TABLE IF NOT EXISTS pc_cabinet (
  NAME                    VARCHAR(100) PRIMARY KEY,
  VOLUME                  DECIMAL(6,2),
  MAX_MOTHERBOARD_SIZE    VARCHAR(20),
  MAX_COOLER_HEIGHT       INT,
  WEIGHT                  DECIMAL(5,2),
  MAX_VC_LENGTH           INT NOT NULL,
  WATER_COOLING_SUPPORT   TINYINT(1),
  NO_OF_EXPANSION_SLOTS   INT
);

-- Scratch table the app uses to persist the "current" build server-side.
-- Recreated by /addcpu.php (fresh build start) and used elsewhere via
-- INSERT ... ON DUPLICATE KEY UPDATE.
CREATE TABLE IF NOT EXISTS mybuild (
  SNO    INT UNIQUE AUTO_INCREMENT,
  NAME   VARCHAR(50) PRIMARY KEY,
  PRICE  DECIMAL(10,2)
);
