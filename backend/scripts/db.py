import psycopg2

def get_conn():
    return psycopg2.connect(
        host="db",
        database="ssd",
        user="postgres",
        password="123"
    )

