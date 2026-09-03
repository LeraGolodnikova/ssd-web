BEGIN;

CREATE TABLE IF NOT EXISTS public.controller_datasheets
(
    id serial NOT NULL,
    manufacturer text,
    file_name text,
    relative_path text,
    scanned_at timestamp without time zone DEFAULT now(),
    CONSTRAINT controller_datasheets_pkey PRIMARY KEY (id),
    CONSTRAINT controller_datasheets_manufacturer_key UNIQUE (manufacturer)
);

CREATE TABLE IF NOT EXISTS public.firmware_presence
(
    id serial NOT NULL,
    manufacturer text NOT NULL,
    series text NOT NULL,
    relative_path text NOT NULL,
    scanned_at timestamp without time zone DEFAULT now(),
    CONSTRAINT firmware_presence_pkey PRIMARY KEY (id),
    CONSTRAINT firmware_presence_manufacturer_series_key UNIQUE (manufacturer, series)
);

CREATE TABLE IF NOT EXISTS public.manufacturers
(
    id serial NOT NULL,
    name text NOT NULL,
    CONSTRAINT manufacturers_pkey PRIMARY KEY (id),
    CONSTRAINT manufacturers_name_key UNIQUE (name)
);

CREATE TABLE IF NOT EXISTS public.ssds
(
    id serial NOT NULL,
    manufacturer_id integer,
    manufacturer_ref_id text,
    ssd_ref_id text,
    series text,
    model text,
    interface text,
    form_factor text,
    controller text,
    capacity_gb integer,
    capacity_min_gb integer,
    capacity_max_gb integer,
    CONSTRAINT ssds_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.memory_specs
(
    id serial NOT NULL,
    ssd_id integer,
    memory_type text,
    memory_manufacturer text,
    tech_process_nm integer,
    tech_process_min_nm integer,
    tech_process_max_nm integer,
    memory_capacity_gbit integer,
    CONSTRAINT memory_specs_pkey PRIMARY KEY (id),
    CONSTRAINT memory_specs_ssd_id_fkey FOREIGN KEY (ssd_id)
        REFERENCES public.ssds (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.ssd_utilities
(
    id serial NOT NULL,
    manufacturer text NOT NULL,
    utility_name text NOT NULL,
    note text,
    CONSTRAINT ssd_utilities_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.utility_presence
(
    id serial NOT NULL,
    manufacturer text NOT NULL,
    relative_path text NOT NULL,
    scanned_at timestamp without time zone DEFAULT now(),
    CONSTRAINT utility_presence_pkey PRIMARY KEY (id),
    CONSTRAINT utility_presence_manufacturer_key UNIQUE (manufacturer)
);

ALTER TABLE IF EXISTS public.ssds
    ADD CONSTRAINT ssds_manufacturer_id_fkey FOREIGN KEY (manufacturer_id)
    REFERENCES public.manufacturers (id);

END;
